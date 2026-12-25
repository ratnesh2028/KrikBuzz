import { Route, Routes, useParams } from 'react-router-dom';
import MatchListPage from './pages/MatchListPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import MatchPage from './pages/MatchPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

function MatchRoute() {
  const { matchId } = useParams();
  if (matchId !== 'demo') {
    return (
      <NotFoundPage
        title="Match not found"
        message="That match is not on the card. The live demo match is the only one playing right now."
      />
    );
  }
  return <MatchPage matchId={matchId} />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MatchListPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/match/:matchId" element={<MatchRoute />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
