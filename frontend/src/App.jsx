
import { BrowserRouter, Routes, Route } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout.jsx";
import ProtectedRoute from "./components/common/ProtectedRoute.jsx";
import DashboardPage from "./pages/dashboard/DashboardPage.jsx";
import LoginPage from "./pages/auth/LoginPage.jsx";
import RegisterPage from "./pages/auth/RegisterPage.jsx";
import GroupsPage from './pages/groups/GroupsPage.jsx'
import GroupDetailsPage from "./pages/groups/GroupDetailsPage";
import AddExpensePage from "./pages/expenses/AddExpensePage";
import ExpenseDetailsPage from "./pages/expenses/ExpenseDetailsPage.jsx";
import SettlementsPage from "./pages/settlements/SettlementsPage.jsx";
import ExpensesPage from "./pages/expenses/ExpensesPage.jsx";

function Placeholder({ title }) {
  return (
    <div className="max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold text-text-primary">
        {title}
      </h1>

      <p className="text-sm text-text-secondary mt-2">
        This section is under development.
      </p>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* Public authentication pages */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected application pages */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<DashboardPage />} />

          <Route path="/groups" element={<GroupsPage />} />
          <Route path="/settlements" element={<SettlementsPage />} />
          <Route path="/expenses" element = {<ExpensesPage />} />
          <Route path="/groups/:groupId" element={<GroupDetailsPage />} /> 

          <Route path="/groups/:groupId/expenses/new" element={< AddExpensePage />} />
          <Route path="/groups/:groupId/expenses/:expenseId/edit" element={<AddExpensePage />} />
          <Route path="/groups/:groupId/expenses/:expenseId" element={<ExpenseDetailsPage />} />


          <Route path="/settings" element={<Placeholder title="Settings" />} />
        </Route>

      </Routes>
    </BrowserRouter>
  );
}

export default App;
