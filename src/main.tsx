import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './context/AuthContext'
import { MembersProvider } from './context/MembersContext'
import { ProfileProvider } from './context/ProfileContext'
import { DataProvider } from './context/DataContext'
import { HomeProvider } from './context/HomeContext'
import { StarsProvider } from './context/StarsContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <MembersProvider>
      <ProfileProvider>
        <DataProvider>
          <HomeProvider>
            <StarsProvider>
              <App />
            </StarsProvider>
          </HomeProvider>
        </DataProvider>
      </ProfileProvider>
      </MembersProvider>
    </AuthProvider>
  </StrictMode>,
)
