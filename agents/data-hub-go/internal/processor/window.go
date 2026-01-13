package processor

import (
	"sync"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/gdpr"
)

// WindowType represents the type of time window
type WindowType int

const (
	// TumblingWindow - fixed-size, non-overlapping windows
	TumblingWindow WindowType = iota
	// SlidingWindow - fixed-size, overlapping windows
	SlidingWindow
	// SessionWindow - dynamic windows based on activity gaps
	SessionWindow
)

// WindowedEvent represents an event with window metadata
type WindowedEvent struct {
	Event       *gdpr.AnonymizedEvent
	WindowStart time.Time
	WindowEnd   time.Time
	WindowKey   string
}

// WindowConfig holds window configuration
type WindowConfig struct {
	Type         WindowType
	Size         time.Duration
	Slide        time.Duration // Only for sliding windows
	SessionGap   time.Duration // Only for session windows
	MaxLateness  time.Duration // Allowed late event time
	AllowedDelay time.Duration // Grace period for late events
}

// Window represents a time window with accumulated events
type Window struct {
	Key       string
	Start     time.Time
	End       time.Time
	Events    []*gdpr.AnonymizedEvent
	CreatedAt time.Time
	mu        sync.RWMutex
}

// WindowManager manages time-based windows
type WindowManager struct {
	config          WindowConfig
	windows         map[string]*Window
	sessionWindows  map[string]*Window // Keyed by session ID
	onWindowClose   func(*Window)
	mu              sync.RWMutex
	cleanupInterval time.Duration
	stopCleanup     chan struct{}
}

// NewWindowManager creates a new window manager
func NewWindowManager(config WindowConfig) *WindowManager {
	wm := &WindowManager{
		config:          config,
		windows:         make(map[string]*Window),
		sessionWindows:  make(map[string]*Window),
		cleanupInterval: config.Size,
		stopCleanup:     make(chan struct{}),
	}

	// Start background cleanup for closed windows
	go wm.cleanupLoop()

	return wm
}

// SetOnWindowClose sets the callback for when a window closes
func (wm *WindowManager) SetOnWindowClose(callback func(*Window)) {
	wm.mu.Lock()
	defer wm.mu.Unlock()
	wm.onWindowClose = callback
}

// Add adds an event to the appropriate window(s)
func (wm *WindowManager) Add(event *gdpr.AnonymizedEvent) []string {
	wm.mu.Lock()
	defer wm.mu.Unlock()

	var windowKeys []string

	switch wm.config.Type {
	case TumblingWindow:
		windowKeys = wm.addToTumblingWindow(event)
	case SlidingWindow:
		windowKeys = wm.addToSlidingWindows(event)
	case SessionWindow:
		windowKeys = wm.addToSessionWindow(event)
	}

	return windowKeys
}

// addToTumblingWindow adds event to a tumbling (fixed) window
func (wm *WindowManager) addToTumblingWindow(event *gdpr.AnonymizedEvent) []string {
	windowStart := event.Timestamp.Truncate(wm.config.Size)
	windowEnd := windowStart.Add(wm.config.Size)
	windowKey := windowStart.Format(time.RFC3339)

	window, exists := wm.windows[windowKey]
	if !exists {
		window = &Window{
			Key:       windowKey,
			Start:     windowStart,
			End:       windowEnd,
			Events:    make([]*gdpr.AnonymizedEvent, 0),
			CreatedAt: time.Now(),
		}
		wm.windows[windowKey] = window
	}

	window.mu.Lock()
	window.Events = append(window.Events, event)
	window.mu.Unlock()

	return []string{windowKey}
}

// addToSlidingWindows adds event to all overlapping sliding windows
func (wm *WindowManager) addToSlidingWindows(event *gdpr.AnonymizedEvent) []string {
	var windowKeys []string

	// Calculate all windows this event belongs to
	eventTime := event.Timestamp
	windowSize := wm.config.Size
	slide := wm.config.Slide

	// Find the earliest window that includes this event
	earliestStart := eventTime.Add(-windowSize).Truncate(slide).Add(slide)
	if earliestStart.Add(windowSize).Before(eventTime) {
		earliestStart = earliestStart.Add(slide)
	}

	// Add to all windows that include this event
	for start := earliestStart; !start.After(eventTime); start = start.Add(slide) {
		end := start.Add(windowSize)
		if end.After(eventTime) {
			windowKey := start.Format(time.RFC3339)

			window, exists := wm.windows[windowKey]
			if !exists {
				window = &Window{
					Key:       windowKey,
					Start:     start,
					End:       end,
					Events:    make([]*gdpr.AnonymizedEvent, 0),
					CreatedAt: time.Now(),
				}
				wm.windows[windowKey] = window
			}

			window.mu.Lock()
			window.Events = append(window.Events, event)
			window.mu.Unlock()

			windowKeys = append(windowKeys, windowKey)
		}
	}

	return windowKeys
}

// addToSessionWindow adds event to a session window
func (wm *WindowManager) addToSessionWindow(event *gdpr.AnonymizedEvent) []string {
	sessionKey := event.SessionHash

	window, exists := wm.sessionWindows[sessionKey]
	if !exists {
		// Create new session window
		window = &Window{
			Key:       sessionKey,
			Start:     event.Timestamp,
			End:       event.Timestamp.Add(wm.config.SessionGap),
			Events:    make([]*gdpr.AnonymizedEvent, 0),
			CreatedAt: time.Now(),
		}
		wm.sessionWindows[sessionKey] = window
	} else {
		// Extend session window
		window.mu.Lock()
		if event.Timestamp.After(window.End) {
			// Event is outside session gap, close old window and create new one
			window.mu.Unlock()

			// Trigger window close callback
			if wm.onWindowClose != nil {
				go wm.onWindowClose(window)
			}

			// Create new session window
			window = &Window{
				Key:       sessionKey,
				Start:     event.Timestamp,
				End:       event.Timestamp.Add(wm.config.SessionGap),
				Events:    make([]*gdpr.AnonymizedEvent, 0),
				CreatedAt: time.Now(),
			}
			wm.sessionWindows[sessionKey] = window
		} else {
			// Extend the session
			window.End = event.Timestamp.Add(wm.config.SessionGap)
			window.mu.Unlock()
		}
	}

	window.mu.Lock()
	window.Events = append(window.Events, event)
	window.mu.Unlock()

	return []string{sessionKey}
}

// GetWindow returns a specific window by key
func (wm *WindowManager) GetWindow(key string) (*Window, bool) {
	wm.mu.RLock()
	defer wm.mu.RUnlock()

	window, exists := wm.windows[key]
	if !exists {
		window, exists = wm.sessionWindows[key]
	}
	return window, exists
}

// GetClosedWindows returns all windows that have closed (past their end time)
func (wm *WindowManager) GetClosedWindows() []*Window {
	wm.mu.RLock()
	defer wm.mu.RUnlock()

	now := time.Now()
	allowedDelay := wm.config.AllowedDelay
	var closed []*Window

	for _, window := range wm.windows {
		if window.End.Add(allowedDelay).Before(now) {
			closed = append(closed, window)
		}
	}

	for _, window := range wm.sessionWindows {
		if window.End.Before(now) {
			closed = append(closed, window)
		}
	}

	return closed
}

// CloseWindow closes a window and triggers the callback
func (wm *WindowManager) CloseWindow(key string) *Window {
	wm.mu.Lock()
	defer wm.mu.Unlock()

	window, exists := wm.windows[key]
	if exists {
		delete(wm.windows, key)
		if wm.onWindowClose != nil {
			go wm.onWindowClose(window)
		}
		return window
	}

	window, exists = wm.sessionWindows[key]
	if exists {
		delete(wm.sessionWindows, key)
		if wm.onWindowClose != nil {
			go wm.onWindowClose(window)
		}
		return window
	}

	return nil
}

// cleanupLoop periodically closes expired windows
func (wm *WindowManager) cleanupLoop() {
	ticker := time.NewTicker(wm.cleanupInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			wm.cleanup()
		case <-wm.stopCleanup:
			return
		}
	}
}

// cleanup removes and processes closed windows
func (wm *WindowManager) cleanup() {
	closed := wm.GetClosedWindows()
	for _, window := range closed {
		wm.CloseWindow(window.Key)
	}
}

// Stop stops the window manager cleanup loop
func (wm *WindowManager) Stop() {
	close(wm.stopCleanup)
}

// WindowCount returns the number of active windows
func (wm *WindowManager) WindowCount() int {
	wm.mu.RLock()
	defer wm.mu.RUnlock()
	return len(wm.windows) + len(wm.sessionWindows)
}

// GetWindowStats returns statistics about windows
func (wm *WindowManager) GetWindowStats() WindowStats {
	wm.mu.RLock()
	defer wm.mu.RUnlock()

	totalEvents := 0
	for _, w := range wm.windows {
		w.mu.RLock()
		totalEvents += len(w.Events)
		w.mu.RUnlock()
	}
	for _, w := range wm.sessionWindows {
		w.mu.RLock()
		totalEvents += len(w.Events)
		w.mu.RUnlock()
	}

	return WindowStats{
		ActiveWindows:   len(wm.windows),
		SessionWindows:  len(wm.sessionWindows),
		TotalEvents:     totalEvents,
		WindowType:      wm.config.Type,
		WindowSize:      wm.config.Size,
		WindowSlide:     wm.config.Slide,
		SessionGap:      wm.config.SessionGap,
	}
}

// WindowStats holds window statistics
type WindowStats struct {
	ActiveWindows  int           `json:"active_windows"`
	SessionWindows int           `json:"session_windows"`
	TotalEvents    int           `json:"total_events"`
	WindowType     WindowType    `json:"window_type"`
	WindowSize     time.Duration `json:"window_size"`
	WindowSlide    time.Duration `json:"window_slide"`
	SessionGap     time.Duration `json:"session_gap"`
}
