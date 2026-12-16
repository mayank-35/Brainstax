import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./Pages/Login";
const Dashboard = lazy(() => import("./Pages/Dashboard"));
const Leads = lazy(() => import("./Pages/Leads"));
const LeadDetails = lazy(() => import("./Pages/LeadDetails"));
const LeadOverview = lazy(() => import("./Pages/LeadOverview"));
const Quotations = lazy(() => import("./Pages/Quotations"));
const QuotationDetails = lazy(() => import("./Pages/QuotationDetails"));
const SalesOrders = lazy(() => import("./Pages/SalesOrders"));
const Proformas = lazy(() => import("./Pages/Proformas").then(module => ({ default: module.Proformas })));
const ProformaDetails = lazy(() => import("./Pages/Proformas").then(module => ({ default: module.ProformaDetails })));
const SalesOrderDetails = lazy(() => import("./Pages/SalesOrderDetails"));
const SalesBilling = lazy(() => import("./Pages/SalesBilling"));
const SalesReturn = lazy(() => import("./Pages/SalesReturn"));
const RentalOrderDetails = lazy(() => import("./Pages/RentalOrderDetails"));
const RentalOrders = lazy(() => import("./Pages/RentalOrders"));
const RentalMovement = lazy(() => import("./Pages/RentalMovement"));
const Contacts = lazy(() => import("./Pages/Contacts"));
const Companies = lazy(() => import("./Pages/Companies").then(module => ({ default: module.Companies })));
const CustomerDetails = lazy(() => import("./Pages/Companies").then(module => ({ default: module.CustomerDetails })));
const ServiceTickets = lazy(() => import("./Pages/ServiceTickets"));
const TicketDetails = lazy(() => import("./Pages/TicketDetails"));
const Tasks = lazy(() => import("./Pages/Tasks"));
const Settings = lazy(() => import("./Pages/Settings"));
const UserManagement = lazy(() => import("./Pages/UserManagement"));

import ProtectedRoute from "./components/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p role="status" className="p-6 text-purple-800">Loading page...</p>}>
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

          <Route path="/proformas" element={<Proformas/>}/>
          <Route path="/proformas/:id" element={<ProformaDetails/>}/>
          {/* Dashboard */}

          <Route
            path="/dashboard"
            element={<Dashboard />}
          />

          {/* Lead Management */}
          <Route path="/leads/:id" element={<LeadDetails/>}/>
          <Route path="/contacts/:id" element={<CustomerDetails contact/>}/>
          <Route path="/companies" element={<Companies/>}/>
          <Route path="/tasks" element={<Tasks/>}/>
          <Route path="/service-tickets/:id" element={<TicketDetails/>}/>
          <Route path="/companies/:id" element={<CustomerDetails/>}/>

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

          <Route path="/rental-orders/:id" element={<RentalOrderDetails/>}/>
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
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
