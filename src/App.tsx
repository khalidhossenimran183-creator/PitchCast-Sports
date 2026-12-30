/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { StudioDashboard } from './pages/StudioDashboard';
import { MobileCameraPage } from './pages/MobileCameraPage';
import { RemoteScorerPage } from './pages/RemoteScorerPage';
import { CleanOutputPage } from './pages/CleanOutputPage';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  const path =
    typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') || '/' : '/';

  let view = <StudioDashboard />;
  if (path === '/cam') {
    view = <MobileCameraPage />;
  } else if (path === '/score') {
    view = <RemoteScorerPage />;
  } else if (path === '/output') {
    view = <CleanOutputPage />;
  }

  return (
    <>
      {view}
      <OfflineIndicator />
    </>
  );
}
