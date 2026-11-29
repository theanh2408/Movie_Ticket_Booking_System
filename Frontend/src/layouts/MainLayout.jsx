import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { cn } from '../lib/cn';

export const MainLayout = ({
  children,
  className = '',
  mainClassName = '',
  footerClassName = '',
}) => {
  return (
    <div className={cn('min-h-screen flex flex-col bg-surface text-on-surface selection:bg-[#005198] selection:text-white', className)}>
      <Header />
      <main className={cn('flex-1 pt-20', mainClassName)}>
        {children}
      </main>
      <Footer className={footerClassName} />
    </div>
  );
};
