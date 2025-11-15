// Mock API for demo mode
export class MockApiClient {
  private mockUser = {
    id: 'demo-user-123',
    email: 'demo@nexusgames.com',
    username: 'DemoPlayer',
    currency: 'USD',
    balance: 1000.00,
    createdAt: new Date().toISOString(),
  };

  private mockToken = 'demo-token-' + Math.random().toString(36);

  async login(email: string, password: string) {
    await this.delay(500);
    return {
      token: this.mockToken,
      user: this.mockUser,
    };
  }

  async register(userData: any) {
    await this.delay(500);
    return {
      token: this.mockToken,
      user: { ...this.mockUser, ...userData },
    };
  }

  async logout() {
    await this.delay(200);
    return { success: true };
  }

  async getProfile() {
    await this.delay(300);
    return this.mockUser;
  }

  async getBalance() {
    await this.delay(300);
    return {
      balance: this.mockUser.balance,
      currency: this.mockUser.currency,
    };
  }

  async deposit(amount: number, paymentMethod: string) {
    await this.delay(1000);
    this.mockUser.balance += amount;
    return {
      success: true,
      newBalance: this.mockUser.balance,
      transactionId: 'TXN-' + Date.now(),
    };
  }

  async withdraw(amount: number, paymentMethod: string) {
    await this.delay(1000);
    this.mockUser.balance -= amount;
    return {
      success: true,
      newBalance: this.mockUser.balance,
      transactionId: 'TXN-' + Date.now(),
    };
  }

  async getGames(filters?: any) {
    await this.delay(500);
    return {
      games: [
        { id: '1', name: 'Mega Slots', category: 'slots', provider: 'NetEnt', thumbnail: '/games/1.jpg' },
        { id: '2', name: 'Blackjack Pro', category: 'table', provider: 'Evolution', thumbnail: '/games/2.jpg' },
        { id: '3', name: 'Roulette Royal', category: 'table', provider: 'Evolution', thumbnail: '/games/3.jpg' },
        { id: '4', name: 'Book of Dead', category: 'slots', provider: 'Play\'n GO', thumbnail: '/games/4.jpg' },
      ],
      total: 4,
      page: 1,
      limit: 20,
    };
  }

  async getGame(id: string) {
    await this.delay(300);
    return {
      id,
      name: 'Demo Game',
      category: 'slots',
      provider: 'Demo Provider',
      thumbnail: '/games/demo.jpg',
      description: 'A demo game for testing',
    };
  }

  async launchGame(id: string, mode: 'real' | 'demo' = 'real') {
    await this.delay(500);
    return {
      url: `https://demo.game.url/${id}?mode=${mode}`,
      sessionId: 'SESS-' + Date.now(),
    };
  }

  async getBonuses() {
    await this.delay(400);
    return {
      bonuses: [
        { id: '1', name: 'Welcome Bonus', amount: 100, type: 'deposit', claimed: false },
        { id: '2', name: 'Free Spins', amount: 50, type: 'freespins', claimed: false },
      ],
    };
  }

  async claimBonus(bonusId: string) {
    await this.delay(500);
    return {
      success: true,
      bonus: { id: bonusId, claimed: true },
    };
  }

  private delay(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const mockApi = new MockApiClient();
