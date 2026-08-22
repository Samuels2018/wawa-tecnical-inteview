import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ConflictsBanner } from './components/ConflictsBanner';
import { ConflictsPage } from './pages/ConflictsPage';
import { RouteDetailPage } from './pages/RouteDetailPage';
import { RoutesListPage } from './pages/RoutesListPage';

export function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5_000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {/* Global conflict awareness on every screen, not just the detail page. */}
      <ConflictsBanner />
      <Routes>
        <Route path="/" element={<RoutesListPage />} />
        <Route path="/routes/:id" element={<RouteDetailPage />} />
        <Route path="/conflicts" element={<ConflictsPage />} />
      </Routes>
    </QueryClientProvider>
  );
}
