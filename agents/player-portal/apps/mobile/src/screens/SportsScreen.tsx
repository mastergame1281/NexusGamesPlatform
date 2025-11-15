import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SportsScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Sports Betting</Text>
        <View style={styles.liveIndicator}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>45 Live</Text>
        </View>
      </View>

      <ScrollView style={styles.content}>
        <Text style={styles.sectionTitle}>Live Now</Text>
        <View style={styles.matchCard}>
          <Text style={styles.league}>Premier League</Text>
          <View style={styles.matchTeams}>
            <View style={styles.team}>
              <Text style={styles.teamName}>Manchester United</Text>
              <Text style={styles.score}>1</Text>
            </View>
            <Text style={styles.vs}>-</Text>
            <View style={styles.team}>
              <Text style={styles.teamName}>Liverpool</Text>
              <Text style={styles.score}>2</Text>
            </View>
          </View>
          <View style={styles.oddsRow}>
            <View style={styles.oddButton}>
              <Text style={styles.oddText}>3.5</Text>
            </View>
            <View style={styles.oddButton}>
              <Text style={styles.oddText}>3.2</Text>
            </View>
            <View style={styles.oddButton}>
              <Text style={styles.oddText}>2.1</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c4a6e',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  liveDot: {
    width: 8,
    height: 8,
    backgroundColor: '#ef4444',
    borderRadius: 4,
    marginRight: 6,
  },
  liveText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
  },
  matchCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  league: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 12,
  },
  matchTeams: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  team: {
    flex: 1,
  },
  teamName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  score: {
    color: '#fff',
    fontSize: 32,
    fontWeight: 'bold',
    marginTop: 4,
  },
  vs: {
    color: '#94a3b8',
    fontSize: 20,
    marginHorizontal: 16,
  },
  oddsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  oddButton: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  oddText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
