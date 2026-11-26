import { useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import AdminLayout from "./layouts/AdminLayout";
import StoreLayout from "./layouts/StoreLayout";
import Customers from "./pages/admin/Customers";
import Dashboard from "./pages/admin/Dashboard";
import Login from "./pages/admin/Login";
import OrderDetail from "./pages/admin/OrderDetail";
import Orders from "./pages/admin/Orders";
import ProductForm from "./pages/admin/ProductForm";
import Products from "./pages/admin/Products";
import StoreSettingsPage from "./pages/admin/StoreSettingsPage";
import History from "./pages/integration/History";
import Overview from "./pages/integration/Overview";
import Workspace from "./pages/integration/Workspace";
import Cart from "./pages/store/Cart";
import Checkout from "./pages/store/Checkout";
import Home from "./pages/store/Home";
import OrderConfirmation from "./pages/store/OrderConfirmation";
import ProductDetail from "./pages/store/ProductDetail";
import Shop from "./pages/store/Shop";

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-6xl font-bold">404</p>
      <p className="mt-3 text-gray-600">This page doesn't exist.</p>
      <Link to="/" className="btn-primary mt-6">Go home</Link>
    </div>
  );
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <Routes>
        <Route element={<StoreLayout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="products/:slug" element={<ProductDetail />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="order/:number" element={<OrderConfirmation />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="admin/login" element={<Login />} />
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="products/:id" element={<ProductForm />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="customers" element={<Customers />} />
          <Route path="settings" element={<StoreSettingsPage />} />
        </Route>
        <Route path="integration" element={<AdminLayout />}>
          <Route index element={<Overview />} />
          <Route path="workspace" element={<Workspace />} />
          <Route path="history" element={<History />} />
        </Route>
      </Routes>
    </>
  );
}
