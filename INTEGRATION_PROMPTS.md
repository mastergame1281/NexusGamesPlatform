# Bonus Engine Integration Prompts

## For Admin Portal Developers

### Prompt 1: Setup Bonus Engine API Client

```
Language: TypeScript 5.x
Framework: React 19 + Next.js 15
Task: Create a reusable Bonus Engine API client with full TypeScript support

Context:
- Bonus Engine runs at http://kong-gateway/bonus (Kong proxy)
- Staging: http://kong-staging/bonus
- Authentication: Bearer JWT token from auth-service
- Base URL should be configurable via environment variables

Requirements:
1. Create BonusEngineClient class with methods:
   - listBonuses(filters?: {status?: BonusStatus, type?: BonusType}) -> Bonus[]
   - getBonusById(id: string) -> Bonus
   - createBonus(data: CreateBonusDto) -> Bonus
   - updateBonus(id: string, data: UpdateBonusDto) -> Bonus
   - deleteBonus(id: string) -> void
   - getPlayerBonuses(playerId: string) -> PlayerBonus[]
   - getAllTemplates() -> BonusTemplate[]
   - getTemplateById(id: string) -> BonusTemplate

2. Error handling:
   - Catch and map HTTP status codes to specific errors
   - Retry logic for transient failures (500, 503)
   - Log failed requests with context

3. Type definitions:
   - Create TypeScript interfaces matching bonus-engine DTOs
   - Enum types for BonusStatus and BonusType
   - Proper typing for API responses

4. Request/response:
   - Add Authorization header with Bearer token
   - Handle JSON serialization
   - 5s timeout on requests
   - Automatic JSON parsing

Export the client as a singleton for use across components.
Include JSDoc comments for each method.
```

### Prompt 2: Admin Bonuses Management Page

```
Language: TypeScript 5.x with React 19
Framework: Next.js 15 + React Query/TanStack Query + shadcn/ui
Task: Build admin bonuses management page with CRUD operations

Context:
- Part of admin-portal dashboard
- Protected route (requires admin role)
- Uses BonusEngineClient from previous setup
- Layout should match existing admin UI patterns

Requirements:
1. Components needed:
   - BonusesTable: Display list of bonuses with columns:
     * Name, Type, Status, Wager Multiplier, Validity Days, Priority
     * Edit and Delete action buttons
     * Row selection for bulk operations
   - CreateBonusDialog: Modal form to create new bonus
   - EditBonusDialog: Modal form to edit existing bonus
   - DeleteBonusConfirmation: Confirmation dialog

2. Features:
   - Filter bonuses by Status (ACTIVE/INACTIVE/EXPIRED/DRAFT)
   - Filter by Type (WELCOME/DEPOSIT/NO_DEPOSIT/FREE_SPINS/etc)
   - Sort by name, created date, priority
   - Search by name
   - Pagination (10/25/50 rows per page)
   - Inline editing for priority field

3. Form validation:
   - Name: required, max 255 chars
   - Type: required enum
   - Wager Multiplier: required, min 1
   - Validity Days: required, min 1
   - Amount or Percentage: at least one required
   - If Amount: positive number, max 2 decimals
   - If Percentage: 0-100, max 2 decimals
   - Start/End dates: end must be after start

4. User feedback:
   - Loading states for all async operations
   - Toast notifications for success/error
   - Disabled actions while loading
   - Optimistic updates where appropriate
   - Proper error messages from server

5. Permissions:
   - Show Edit/Delete only for admin users
   - Disable actions for EXPIRED status
   - Warn before deleting active bonuses

Use React Query for data fetching and caching.
Implement proper error boundaries.
Add TypeScript strict mode throughout.
```

### Prompt 3: Bonus Templates Management

```
Language: TypeScript 5.x with React 19
Framework: Next.js 15 + React Query
Task: Create bonus templates viewer and manager for admins

Context:
- Templates are pre-configured bonus configurations
- Admins can view and clone templates to create new bonuses
- Located in admin bonus management section
- Read-only view for templates (or template management if expanded)

Requirements:
1. Components:
   - BonusTemplatesTable: Display available templates
     * Columns: Template ID, Name, Type, Wager Multiplier, Created Date
     * "Use Template" button
   - BonusTemplateDetail: Modal showing full template details
   - CloneFromTemplateDialog: Create bonus from template with pre-filled values

2. Features:
   - Filter templates by type
   - Search by name
   - Show template creation form when "Use Template" clicked
   - Pre-populate form fields from template
   - Allow admin to override template values before creating

3. Integration:
   - Fetch templates via BonusEngineClient.getAllTemplates()
   - Show spinner while loading
   - Cache template list with 5-minute stale time
   - Allow manual refresh

State management: React Query
Caching strategy: Templates stale after 5 minutes
Error handling: Show error toast with retry button
```

### Prompt 4: Campaign Management Page

```
Language: TypeScript 5.x with React 19
Framework: Next.js 15 + React Query
Task: Build campaign management dashboard for admins

Context:
- Campaigns organize bonuses and target specific player segments
- Support A/B testing with campaign variants
- Track impressions, clicks, conversions, ROI
- Integrated with bonus-engine API

Requirements:
1. Components:
   - CampaignsTable: List all campaigns with:
     * Name, Type, Status, Start/End Date, Budget, Spent, ROI
     * Status badge (color-coded)
     * Edit/Delete actions
   - CreateCampaignDialog: Form to create new campaign
   - EditCampaignDialog: Form to edit campaign
   - CampaignStats: Modal showing detailed campaign statistics
     * Graph of impressions/clicks over time
     * Conversion rate trend
     * ROI metrics

2. Features:
   - Filter by Status (DRAFT/ACTIVE/PAUSED/COMPLETED/ARCHIVED)
   - Filter by Type (PROMOTIONAL/RETENTION/REACTIVATION/VIP/SEASONAL)
   - Sort by budget, ROI, created date
   - Search by campaign name
   - Pagination (10/25/50 rows)
   - Bulk status change (pause multiple campaigns)

3. Form fields:
   - Name (required, max 255)
   - Description (optional)
   - Type (required enum)
   - Start/End dates (required, end after start)
   - Budget (required, positive number)
   - Target audience JSON editor with:
     * Countries (multi-select)
     * Player segments (multi-select)
     * VIP levels (multi-select)
     * Age range (min/max)
     * Registration date range
     * Last activity days
   - Enable A/B testing (checkbox)
   - Metadata editor (JSON)

4. Features:
   - Show budget spent and remaining
   - Disable operations on COMPLETED/ARCHIVED campaigns
   - Warn before deleting ACTIVE campaigns
   - Real-time stats refresh every 30 seconds for ACTIVE campaigns
   - Export campaign performance as CSV

Use React Query with proper invalidation strategy
Show loading skeletons on first load
Chart library: recharts for graphs
Complex form: use react-hook-form
```

### Prompt 5: Campaign Linking with Bonuses

```
Language: TypeScript 5.x with React 19
Task: Create interface to link bonuses to campaigns

Context:
- Campaigns reference bonuses via campaignId field
- Need to show which bonuses are in which campaigns
- Allow bulk linking/unlinking
- Visual confirmation of relationships

Requirements:
1. Component: CampaignBonusLinker
   - Two-column layout:
     * Left: Available bonuses (not linked to this campaign)
     * Right: Linked bonuses (already in this campaign)
   - Drag-and-drop to move bonuses between columns
   - Or use arrow buttons to move
   - Counts on each column header
   - Search/filter bonuses on both sides

2. Features:
   - Save button to commit changes
   - Confirmation dialog for unlinking
   - Show bonus details on hover
   - Disable linked bonuses from left column
   - Show loading state during save

3. Integration:
   - Get available bonuses via BonusEngineClient.listBonuses()
   - Get campaign bonuses via filtering
   - Use bulk update to link/unlink
   - Invalidate campaign and bonus caches after update

Modal or drawer in campaign edit form
Support for keyboard navigation
Accessibility: ARIA labels for drag-drop
```

---

## For Player Portal Developers

### Prompt 1: Setup Bonus Engine Client for Player

```
Language: TypeScript 5.x
Framework: React 19 + Next.js 15
Task: Create lightweight Bonus Engine API client for player portal

Context:
- Players should see available bonuses and claim bonuses
- Uses same bonus-engine API but filtered to public endpoints
- Base URL: http://kong-gateway/bonus (Kong proxy)
- Authentication: Bearer JWT token (player token)
- Different from admin client (read-only for most)

Requirements:
1. Methods needed:
   - getAvailableBonuses() -> Bonus[] (only active bonuses)
   - getBonusById(id: string) -> Bonus (with full details)
   - claimBonus(bonusId: string, depositAmount?: number, bonusCode?: string) -> PlayerBonus
   - getPlayerBonuses(playerId: string) -> PlayerBonus[] (current player's claimed bonuses)
   - forfeitBonus(playerBonusId: string) -> void

2. Error handling:
   - 400 Bad Request: Map to user-friendly messages
     * "Bonus is not active"
     * "Invalid bonus code"
     * "Deposit amount too low"
     * "Max active bonuses reached"
   - 404 Not Found: "Bonus not available"
   - 401 Unauthorized: "Not authenticated"
   - Network errors: Retry with exponential backoff

3. Request handling:
   - Add Authorization header with player JWT
   - 5s timeout
   - JSON serialization/parsing
   - Include error details for debugging

Export singleton client
Include JSDoc comments
Type all responses properly
```

### Prompt 2: Available Bonuses Showcase

```
Language: TypeScript 5.x with React 19
Framework: Next.js 15 + React Query
Task: Create attractive showcase of available bonuses for players

Context:
- Featured on player dashboard or dedicated bonuses page
- Should highlight best available bonuses
- Show bonus details, terms, and claim button
- Mobile-responsive design
- Cached bonus list

Requirements:
1. Components:
   - BonusCard: Individual bonus card showing:
     * Bonus type badge (Welcome/Deposit/Free Spins/etc)
     * Bonus amount or percentage
     * Key terms (wager multiplier, validity days)
     * Free spins count if applicable
     * Brief description
     * "Claim Now" button
   - BonusesGrid: Grid layout of bonus cards
     * 1 column on mobile, 2 on tablet, 3 on desktop
     * Loading skeleton cards while fetching
   - BonusDetailModal: Full details when card is clicked
     * Full description
     * Complete terms and conditions
     * Eligibility requirements
     * Wagering requirements breakdown
     * "Claim" button with optional code input

2. Features:
   - Show only ACTIVE bonuses with valid date range
   - Filter by bonus type (optional)
   - Sort by priority (server-side)
   - Search by name
   - Show "Limited Time" badge for bonuses ending soon
   - Show "Exclusive" badge for VIP bonuses
   - Disable claim button if player not eligible
   - Show tooltip explaining why button is disabled

3. Claim flow:
   - Show form for bonus code if requiresCode is true
   - Show deposit amount input for DEPOSIT type bonuses
   - Show confirmation of bonus terms
   - Call claimBonus() API
   - Show success message with bonus details
   - Update player bonuses list
   - Navigate to bonus details

4. Data management:
   - Fetch via React Query with 2-minute cache
   - Auto-refetch when page becomes visible
   - Background sync enabled
   - Manual refresh button

Use Tailwind CSS for styling
Card-based layout
Smooth animations on interactions
Mobile-first design
Accessibility: Keyboard navigation, ARIA labels
```

### Prompt 3: Player Active Bonuses Dashboard

```
Language: TypeScript 5.x with React 19
Framework: Next.js 15 + React Query
Task: Display player's active bonuses with progress tracking

Context:
- Show bonuses player has claimed
- Track wagering progress
- Show bonus expiration
- Allow forfeiting bonuses
- Part of player dashboard

Requirements:
1. Components:
   - PlayerBonusCard: Show active bonus with:
     * Bonus name and type
     * Bonus amount remaining
     * Wagering requirement and progress bar
     * Days until expiration (countdown)
     * Status badge (ACTIVE/WAGERING/COMPLETED)
     * Forfeit button
   - PlayerBonusesGrid: Grid of player bonus cards
     * Filter by status
     * Sort by expiration date
     * Show "No bonuses" message if empty
   - BonusProgressDetail: Modal with full details
     * Bonus terms
     * Detailed wagering breakdown
     * Games contributing to wagering (if available)
     * Claim history
     * Option to forfeit

2. Features:
   - Progress bars for:
     * Bonus balance remaining / bonus amount
     * Wagering completed / wagering required
   - Color-coded status badges
   - Expiration countdown (days remaining)
   - Show warning if expiring soon (< 3 days)
   - Disable forfeit for completed bonuses
   - Show forfeit confirmation dialog

3. Data:
   - Fetch PlayerBonus[] for current player
   - Include related Bonus details (name, terms, etc)
   - Refresh every minute
   - Update on claim/forfeit

4. User actions:
   - Forfeit bonus with confirmation
   - View full terms and conditions
   - View detailed wagering breakdown
   - Click to play qualifying games

State: React Query with 1-minute stale time
Caching: Include bonus details in response
Error states: Show error message with retry
Loading: Show skeleton cards
Animations: Smooth status transitions
```

### Prompt 4: Bonus Claiming Flow

```
Language: TypeScript 5.x with React 19
Task: Create seamless bonus claiming experience

Context:
- Multi-step or single-step claim process
- Validate bonus eligibility
- Handle bonus codes
- Capture deposit amount for deposit bonuses
- Show confirmation with terms

Requirements:
1. Steps (in sequence):
   Step 1: Show bonus details and eligibility
     - Display bonus offer
     - Show eligibility criteria
     - If not eligible: show reason, no claim button
     - If eligible: show "Proceed" button

   Step 2: Optional - Bonus code input
     - Only if bonus.requiresCode is true
     - Text input with validation
     - Validation on blur
     - Error message if invalid

   Step 3: Optional - Deposit amount
     - Only for DEPOSIT type bonuses
     - Number input with currency symbol
     - Min amount: bonus.minDeposit
     - Show calculated bonus amount
     - Real-time calculation display

   Step 4: Terms acceptance
     - Display terms and conditions
     - Checkbox: "I agree to the terms"
     - Wager requirement clearly stated
     - Show in modal or collapsible section

   Step 5: Confirm and claim
     - Button to submit claim
     - Loading state during submission
     - Show success or error

2. Error handling:
   - Network errors: Show retry button
   - Validation errors: Show on field
   - Server errors: Show user-friendly message
   - Max active bonuses: Show helpful message
   - Not eligible: Show specific reason

3. Success flow:
   - Show success toast/modal
   - Display claimed bonus details
   - Show next steps (play to wager, etc)
   - Button to go to games or dashboard
   - Update player bonuses list

4. Form validation:
   - Code: Match pattern if provided
   - Deposit: Min/max validation
   - All required fields filled
   - Accept terms checkbox

Form library: react-hook-form
Validation: zod or yup schemas
Modal or drawer presentation
Prevent double-submission
Progress indicator if multi-step
Accessibility: Form labels, error announcements
```

### Prompt 5: Bonus Eligibility & Terms

```
Language: TypeScript 5.x with React 19
Task: Display bonus eligibility requirements and terms

Context:
- Players need to understand bonus conditions
- Show if they meet requirements
- Display wagering requirements clearly
- Show restricted games or countries

Requirements:
1. Components:
   - EligibilityChecklist: Show requirements met/not met
     * Country check (if restricted)
     * Age check (if minAge specified)
     * VIP level check (if restricted)
     * Registration age check (if newPlayerOnly)
     * Previous claims check (for one-per-player bonuses)
     * Max active bonuses check
   - TermsAndConditions: Display bonus conditions
     * Bonus amount/percentage
     * Wager multiplier and formula
     * Validity period
     * Game contributions (if restricted)
     * Max withdrawal limits
     * Restricted games (if any)
   - WageringBreakdown: Explain wagering requirement
     * Total wagering needed
     * Current progress (if already claimed)
     * Estimated games to play (at avg bet)
     * Deadline

2. Styling:
   - Green checkmark for met requirements
   - Red X for unmet requirements
   - Yellow warning for expiring soon
   - Code blocks for game restrictions
   - Table for wager contribution rates

3. Data sources:
   - Bonus object for terms
   - PlayerBonus for progress
   - Player profile for eligibility

Show eligibility before claim
Show terms in claim modal
Show progress in active bonus view
Use accordions for long content
Mobile-friendly formatting
Print-friendly styles
```

---

## Integration Checklist

### For Both Portals
- [ ] API client setup with proper error handling
- [ ] Environment variable configuration
- [ ] TypeScript interfaces for all DTOs
- [ ] React Query integration
- [ ] Authentication header injection
- [ ] Network error retry logic
- [ ] Loading states throughout
- [ ] Error boundaries
- [ ] Toast notifications
- [ ] Accessibility testing
- [ ] Mobile responsive design

### Admin-Specific
- [ ] Role-based access control (admin only)
- [ ] Bonus CRUD operations
- [ ] Campaign management
- [ ] Bulk operations
- [ ] Data export/import
- [ ] Audit logging for changes
- [ ] Advanced filtering and search
- [ ] Performance optimization for large datasets

### Player-Specific
- [ ] Claim bonus flow
- [ ] Eligibility checking
- [ ] Wagering progress tracking
- [ ] Terms and conditions display
- [ ] Mobile optimization
- [ ] Guest user handling (if applicable)
- [ ] Notification of expiring bonuses
- [ ] Account security (no sensitive data exposure)

---

## API Reference Quick Links

**Base URL:** `http://kong-gateway/bonus` (via Kong proxy)

**Bonus Endpoints:**
- `POST /bonuses` - Create (admin)
- `GET /bonuses` - List (admin)
- `GET /bonuses/:id` - Get detail
- `PUT /bonuses/:id` - Update (admin)
- `DELETE /bonuses/:id` - Delete (admin)
- `POST /bonuses/claim` - Claim bonus
- `GET /bonuses/player/:playerId` - Get player bonuses
- `GET /bonuses/templates/all` - List templates
- `GET /bonuses/templates/:id` - Get template

**Campaign Endpoints:**
- `POST /campaigns` - Create (admin)
- `GET /campaigns` - List (admin)
- `GET /campaigns/:id` - Get detail (admin)
- `PUT /campaigns/:id` - Update (admin)
- `DELETE /campaigns/:id` - Delete (admin)
- `GET /campaigns/:id/stats` - Get stats (admin)

**Authentication:**
All endpoints except `/health` require Authorization header:
```
Authorization: Bearer <JWT_TOKEN>
```

**Admin Roles:** `admin`, `operator`
**Player Roles:** `player`, `user`

---

## Common Issues & Solutions

### Issue: 401 Unauthorized on API calls
**Solution:** Ensure JWT token is valid and not expired. Check Authorization header format: `Bearer <token>`

### Issue: 400 Bad Request on claim
**Solution:** Common reasons:
- Bonus not active (check status and dates)
- Bonus code required but not provided
- Deposit amount too low
- Player max active bonuses reached
- Invalid bonus code format

### Issue: Form validation not matching server
**Solution:** Ensure client-side DTOs match server schema. Use generated types if available.

### Issue: Slow bonus list loading
**Solution:** Implement pagination, use React Query caching, add filter to reduce data size.

### Issue: Claim button stuck loading
**Solution:** Check network tab for actual request. Verify auth token is still valid.
