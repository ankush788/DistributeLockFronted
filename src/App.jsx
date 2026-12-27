import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LockProvider } from './context/LockContext'
import Layout from './components/Layout'
import ToastContainer from './components/ToastContainer'
import DashboardPage from './pages/DashboardPage'
import SimulationsPage from './pages/SimulationsPage'
import ApiReferencePage from './pages/ApiReferencePage'

export default function App() {
  return (
    <LockProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/simulations" element={<SimulationsPage />} />
            <Route path="/api-docs" element={<ApiReferencePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
        <ToastContainer />
      </BrowserRouter>
    </LockProvider>
  )
}
