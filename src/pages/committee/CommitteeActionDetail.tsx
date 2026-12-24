import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * C6 — retired: committee sign-off detail no longer gates the workflow.
 * Old links land back on the club proposals tracker.
 */
export const CommitteeActionDetail: React.FC = () => {
  const navigate = useNavigate();
  useEffect(() => {
    navigate('/committee/actions', { replace: true });
  }, [navigate]);
  return null;
};

export default CommitteeActionDetail;
