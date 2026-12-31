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
  const rawPath =
    typeof window !== 'undefined'
      ? (window.location.pathname.replace(/\/+$/, '') || '/').toLowerCase()
      : '/';
  const rawHash = typeof window !== 'undefined' ? window.location.hash.toLowerCase() : '';
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const hasHost = Boolean(params?.get('host'));
  const hasSlot = Boolean(params?.get('slot'));
  const hasScorerKey = Boolean(params?.get('key'));

  let view = <StudioDashboard />;
  if (
    rawPath === '/cam' ||
    rawPath.startsWith('/cam/') ||
    rawHash.startsWith('#/cam') ||
    (rawPath === '/' && hasHost && hasSlot)
  ) {
    view = <MobileCameraPage />;
  } else if (
    rawPath === '/score' ||
    rawPath.startsWith('/score/') ||
    rawHash.startsWith('#/score') ||
    (rawPath === '/' && hasHost && hasScorerKey)
  ) {
    view = <RemoteScorerPage />;
  } else if (
    rawPath === '/output' ||
    rawPath.startsWith('/output/') ||
    rawHash.startsWith('#/output')
  ) {
    view = <CleanOutputPage />;
  }

  return (
    <>
      {view}
      <OfflineIndicator />
    </>
  );
}
