import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./Pages/Login";
import Register from "./Pages/Register";
import Dashboard from "./Pages/Dashboard";
import Leads from "./Pages/Leads";
import LeadOverview from "./Pages/LeadOverview";
import SalesOrders from "./Pages/SalesOrders";
import SalesBilling from "./Pages/SalesBilling";
import RentalOrders from "./Pages/RentalOrders";
import RentalMovement from "./Pages/RentalMovement";
import Contacts from "./Pages/Contacts";
import ServiceTickets from "./Pages/ServiceTickets";
import Settings from "./Pages/Settings";

import ProtectedRoute from "./components/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/lead-overview" element={<LeadOverview />} />
          <Route path="/sales-orders" element={<SalesOrders />} />
          <Route path="/sales-billing" element={<SalesBilling />} />
          <Route path="/rental-orders" element={<RentalOrders />} />
          <Route path="/rental-movement" element={<RentalMovement />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/service-tickets" element={<ServiceTickets />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;