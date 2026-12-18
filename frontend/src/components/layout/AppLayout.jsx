
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import MobileHeader from "./MobileHeader";
import MobileNavigation from "./MobileNavigation";

function AppLayout() {
  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar />

      <div className="md:ml-64 min-h-screen flex flex-col">
        <MobileHeader />

        <main className="flex-1 px-5 py-6 pb-24 md:px-8 md:py-8 md:pb-8 lg:px-10">
          <Outlet />
        </main>
      </div>

      <MobileNavigation />
    </div>
  );
}

export default AppLayout;
