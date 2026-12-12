import { useState } from 'react';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { ToastContainer } from './ToastContainer';
import '../../styles/admin.css';

export const AdminLayout = ({ title, subtitle = '', children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="admin-scope min-h-screen flex bg-[#F8F8F8] text-gray-900">
      <AdminSidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          title={title}
          subtitle={subtitle}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
