import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-primary-900 via-secondary-900 to-primary-900">
      <div className="container mx-auto px-4 py-16">
        <div className="text-center">
          <h1 className="text-6xl font-bold text-white mb-6 animate-fade-in">
            Welcome to Nexus Games
          </h1>
          <p className="text-xl text-gray-300 mb-12 animate-slide-up">
            Your ultimate gaming destination
          </p>

          <div className="flex gap-4 justify-center animate-slide-up">
            <Link
              href="/auth/register"
              className="px-8 py-4 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors"
            >
              Get Started
            </Link>
            <Link
              href="/auth/login"
              className="px-8 py-4 bg-white/10 hover:bg-white/20 text-white rounded-lg font-semibold transition-colors backdrop-blur-sm"
            >
              Sign In
            </Link>
          </div>

          <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-8">
            <FeatureCard
              title="30,000+ Games"
              description="Slots, live casino, table games from top providers"
              icon="🎰"
            />
            <FeatureCard
              title="Sports Betting"
              description="Live betting, cash out, and competitive odds"
              icon="⚽"
            />
            <FeatureCard
              title="Instant Deposits"
              description="Fast, secure payments with multiple methods"
              icon="💳"
            />
          </div>
        </div>
      </div>
    </main>
  );
}

function FeatureCard({ title, description, icon }: { title: string; description: string; icon: string }) {
  return (
    <div className="bg-white/5 backdrop-blur-sm rounded-xl p-6 border border-white/10 hover:border-primary-500 transition-colors">
      <div className="text-5xl mb-4">{icon}</div>
      <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
      <p className="text-gray-400">{description}</p>
    </div>
  );
}
