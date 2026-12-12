import { useCallback } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import SudershanIntro from '@/components/SudershanIntro';

const Index = () => {
  const navigate = useNavigate();
  const introSeen = sessionStorage.getItem('sudershan-intro-seen') === 'true';

  const handleComplete = useCallback(() => {
    sessionStorage.setItem('sudershan-intro-seen', 'true');
    navigate('/dashboard', { replace: true });
  }, [navigate]);

  if (introSeen) {
    return <Navigate to="/dashboard" replace />;
  }

  return <SudershanIntro onComplete={handleComplete} />;
};

export default Index;
