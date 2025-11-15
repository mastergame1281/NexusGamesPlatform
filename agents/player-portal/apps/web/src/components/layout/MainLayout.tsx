import Header from './Header';
import Footer from './Footer';
import Sidebar from './Sidebar';
import { ToastContainer } from '@/components/common/Toast';

interface MainLayoutProps {
  children: React.ReactNode;
  showSidebar?: boolean;
}

export default function MainLayout({ children, showSidebar = true }: MainLayoutProps) {
  return (
    <div className="min-h-screen bg-primary-900 flex flex-col">
      <Header />
      <div className="flex flex-1">
        {showSidebar && <Sidebar />}
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
      <Footer />
      <ToastContainer />
    </div>
  );
}
