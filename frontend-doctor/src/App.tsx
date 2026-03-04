import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import ProtectedRoute from "./auth/ProtectedRoute";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";

import PacientesList from "./pages/PacientesList";
import PacienteForm from "./pages/PacienteForm";
import PacienteDetalle from "./pages/PacienteDetalle";
import ConsultasList from "./pages/ConsultasList";
import ConsultaForm from "./pages/ConsultaForm";
import RecetasList from "./pages/RecetasList";
import RecetaForm from "./pages/RecetaForm";
import Informes from "./pages/Informes";
import Configuracion from "./pages/Configuracion";

import MainLayout from "./layout/MainLayout";

export default function App() {
  const baseUrl = import.meta.env.BASE_URL || "/";
  const routerBasename = baseUrl === "/" ? undefined : baseUrl.replace(/\/$/, "");

  return (
    <BrowserRouter basename={routerBasename}>
      <AuthProvider>
        <Routes>
          {/* ========================
              LOGIN (PÚBLICO)
          ========================= */}
          <Route path="/login" element={<Login />} />

          {/* ========================
              DASHBOARD
          ========================= */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <Dashboard />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          {/* ========================
              PACIENTES - LISTADO
          ========================= */}
          <Route
            path="/pacientes"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <PacientesList />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          {/* ========================
              PACIENTES - NUEVO
          ========================= */}
          <Route
            path="/pacientes/nuevo"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <PacienteForm />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          {/* ========================
              PACIENTES - DETALLE
          ========================= */}
          <Route
            path="/pacientes/:id"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <PacienteDetalle />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/consultas"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <ConsultasList />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/consultas/nueva"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <ConsultaForm />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/recetas"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <RecetasList />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/recetas/nueva"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <RecetaForm />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/recetas/:id/editar"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <RecetaForm />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/informes"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <Informes />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/configuracion"
            element={
              <ProtectedRoute allowRoles={["admin"]}>
                <MainLayout>
                  <Configuracion />
                </MainLayout>
              </ProtectedRoute>
            }
          />

          {/* ========================
              REDIRECCIÓN DEFAULT
          ========================= */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
