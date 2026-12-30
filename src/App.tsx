import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { DestinationDetailsPage } from './pages/DestinationDetailsPage';
import { SwipeDiscoveryPage } from './pages/SwipeDiscoveryPage';
import { MyPlacesPage } from './pages/MyPlacesPage';
import { TripConfigPage } from './pages/TripConfigPage';
import { PlanTripPage } from './pages/PlanTripPage';
import { ExploreTripPlacesPage } from './pages/ExploreTripPlacesPage';
import { TripItineraryPage } from './pages/TripItineraryPage';
import { ItineraryPage } from './pages/ItineraryPage';
import { SavedTripsPage } from './pages/SavedTripsPage';
import { TripDetailsPage } from './pages/TripDetailsPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/destination/:destinationId" element={<DestinationDetailsPage />} />
              <Route path="/destination/:destinationId/swipe" element={<SwipeDiscoveryPage />} />
              <Route path="/destination/:destinationId/plan" element={<TripConfigPage />} />
              <Route path="/destination/:destinationId/itinerary" element={<ItineraryPage />} />
              <Route path="/plan-trip" element={<PlanTripPage />} />
              <Route path="/plan-trip/explore" element={<ExploreTripPlacesPage />} />
              <Route path="/plan-trip/itinerary" element={<TripItineraryPage />} />
              <Route path="/my-places" element={<MyPlacesPage />} />
              <Route path="/saved-trips" element={<SavedTripsPage />} />
              <Route path="/saved-trips/:itineraryId" element={<TripDetailsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  );
}
