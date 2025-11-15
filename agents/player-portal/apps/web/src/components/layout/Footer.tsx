import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="bg-primary-950 border-t border-white/10 mt-auto">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* About */}
          <div>
            <h3 className="text-white font-bold mb-4">About Us</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/about" className="text-gray-400 hover:text-white transition-colors">
                  Company Info
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-gray-400 hover:text-white transition-colors">
                  Terms & Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="text-gray-400 hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h3 className="text-white font-bold mb-4">Support</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/help" className="text-gray-400 hover:text-white transition-colors">
                  Help Center
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-gray-400 hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/faq" className="text-gray-400 hover:text-white transition-colors">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>

          {/* Responsible Gaming */}
          <div>
            <h3 className="text-white font-bold mb-4">Responsible Gaming</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/limits" className="text-gray-400 hover:text-white transition-colors">
                  Set Limits
                </Link>
              </li>
              <li>
                <Link href="/self-exclusion" className="text-gray-400 hover:text-white transition-colors">
                  Self-Exclusion
                </Link>
              </li>
              <li>
                <Link href="/help-resources" className="text-gray-400 hover:text-white transition-colors">
                  Help Resources
                </Link>
              </li>
            </ul>
          </div>

          {/* Payment Methods */}
          <div>
            <h3 className="text-white font-bold mb-4">Payment Methods</h3>
            <div className="flex flex-wrap gap-2">
              <div className="px-3 py-1 bg-white/10 rounded text-xs text-white">Visa</div>
              <div className="px-3 py-1 bg-white/10 rounded text-xs text-white">Mastercard</div>
              <div className="px-3 py-1 bg-white/10 rounded text-xs text-white">PayPal</div>
              <div className="px-3 py-1 bg-white/10 rounded text-xs text-white">Skrill</div>
              <div className="px-3 py-1 bg-white/10 rounded text-xs text-white">Neteller</div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 mt-8 pt-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-gray-400 text-sm">
              © 2025 Nexus Games. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <span className="text-gray-400 text-sm">18+ | Play Responsibly</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
