import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./Pages/Login";
import Dashboard from "./Pages/Dashboard";
import Leads from "./Pages/Leads";
import LeadOverview from "./Pages/LeadOverview";
import Quotations from "./Pages/Quotations";
import QuotationDetails from "./Pages/QuotationDetails";
import SalesOrders from "./Pages/SalesOrders";
import SalesOrderDetails from "./Pages/SalesOrderDetails";
import SalesBilling from "./Pages/SalesBilling";
import SalesReturn from "./Pages/SalesReturn";
import RentalOrders from "./Pages/RentalOrders";
import RentalMovement from "./Pages/RentalMovement";
import Contacts from "./Pages/Contacts";
import ServiceTickets from "./Pages/ServiceTickets";
import Settings from "./Pages/Settings";
import UserManagement from "./Pages/UserManagement";

import ProtectedRoute from "./components/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* ========================================
            PUBLIC ROUTES
        ======================================== */}

        <Route
          path="/"
          element={<Login />}
        />

        {/* Public registration disabled */}

        <Route
          path="/register"
          element={<Navigate to="/" replace />}
        />

        {/* ========================================
            PROTECTED ROUTES
        ======================================== */}

        <Route element={<ProtectedRoute />}>

          {/* Dashboard */}

          <Route
            path="/dashboard"
            element={<Dashboard />}
          />

          {/* Lead Management */}

          <Route
            path="/leads"
            element={<Leads />}
          />

          <Route
            path="/lead-overview"
            element={<LeadOverview />}
          />

          {/* Quotation Management */}

          <Route
            path="/quotations"
            element={<Quotations />}
          />

          <Route
            path="/quotations/:id"
            element={<QuotationDetails />}
          />

          {/* Sales Management */}

          <Route
            path="/sales-orders"
            element={<SalesOrders />}
          />

          <Route
            path="/sales-orders/:id"
            element={<SalesOrderDetails />}
          />

          <Route
            path="/sales-billing"
            element={<SalesBilling />}
          />

          <Route
            path="/sales-returns"
            element={<SalesReturn />}
          />

          {/* Rental Management */}

          <Route
            path="/rental-orders"
            element={<RentalOrders />}
          />

          <Route
            path="/rental-movement"
            element={<RentalMovement />}
          />

          {/* Contact Management */}

          <Route
            path="/contacts"
            element={<Contacts />}
          />

          {/* Service Management */}

          <Route
            path="/service-tickets"
            element={<ServiceTickets />}
          />

          {/* User Management */}

          <Route
            path="/user-management"
            element={<UserManagement />}
          />

          {/* Account Settings */}

          <Route
            path="/settings"
            element={<Settings />}
          />

        </Route>

        {/* ========================================
            INVALID ROUTE FALLBACK
        ======================================== */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;