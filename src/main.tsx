import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { DataProvider } from './context/DataContext'
import { HomeProvider } from './context/HomeContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <ProfileProvider>
        <DataProvider>
          <HomeProvider>
            <App />
          </HomeProvider>
        </DataProvider>
      </ProfileProvider>
    </AuthProvider>
  </StrictMode>,
)
