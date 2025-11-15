import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function WalletScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Wallet</Text>
      </View>

      <ScrollView style={styles.content}>
        {/* Balance Cards */}
        <View style={styles.balanceContainer}>
          <View style={[styles.balanceCard, { backgroundColor: '#0ea5e9' }]}>
            <Text style={styles.balanceLabel}>Main Balance</Text>
            <Text style={styles.balanceAmount}>$250.50</Text>
          </View>
          <View style={[styles.balanceCard, { backgroundColor: '#eab308' }]}>
            <Text style={styles.balanceLabel}>Bonus</Text>
            <Text style={styles.balanceAmount}>$25.00</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#16a34a' }]}>
            <Text style={styles.actionIcon}>💳</Text>
            <Text style={styles.actionText}>Deposit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#0ea5e9' }]}>
            <Text style={styles.actionIcon}>💰</Text>
            <Text style={styles.actionText}>Withdraw</Text>
          </TouchableOpacity>
        </View>

        {/* Transaction History */}
        <Text style={styles.sectionTitle}>Recent Transactions</Text>

        <View style={styles.transactionCard}>
          <View style={styles.transactionIcon}>
            <Text style={styles.transactionIconText}>💳</Text>
          </View>
          <View style={styles.transactionDetails}>
            <Text style={styles.transactionType}>Deposit</Text>
            <Text style={styles.transactionDate}>Today, 10:30 AM</Text>
          </View>
          <Text style={styles.transactionAmountPositive}>+$100.00</Text>
        </View>

        <View style={styles.transactionCard}>
          <View style={styles.transactionIcon}>
            <Text style={styles.transactionIconText}>🎰</Text>
          </View>
          <View style={styles.transactionDetails}>
            <Text style={styles.transactionType}>Bet</Text>
            <Text style={styles.transactionDate}>Today, 11:00 AM</Text>
          </View>
          <Text style={styles.transactionAmountNegative}>-$25.00</Text>
        </View>

        <View style={styles.transactionCard}>
          <View style={styles.transactionIcon}>
            <Text style={styles.transactionIconText}>🎉</Text>
          </View>
          <View style={styles.transactionDetails}>
            <Text style={styles.transactionType}>Win</Text>
            <Text style={styles.transactionDate}>Today, 11:30 AM</Text>
          </View>
          <Text style={styles.transactionAmountPositive}>+$75.00</Text>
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
    padding: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  balanceContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  balanceCard: {
    flex: 1,
    borderRadius: 12,
    padding: 20,
  },
  balanceLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 14,
    marginBottom: 8,
  },
  balanceAmount: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  actionIcon: {
    fontSize: 24,
  },
  actionText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  transactionIcon: {
    width: 48,
    height: 48,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  transactionIconText: {
    fontSize: 24,
  },
  transactionDetails: {
    flex: 1,
  },
  transactionType: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  transactionDate: {
    color: '#94a3b8',
    fontSize: 14,
  },
  transactionAmountPositive: {
    color: '#22c55e',
    fontSize: 18,
    fontWeight: 'bold',
  },
  transactionAmountNegative: {
    color: '#ef4444',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
