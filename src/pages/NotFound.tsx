import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, getRoleHomeRoute } from '../context/AuthContext';

export const NotFound: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const homeRoute = getRoleHomeRoute(user?.role);

  return (
    <main className="min-h-screen bg-light-surface text-light-on-surface flex flex-col items-center justify-center p-md md:p-xl font-body">
      <div className="max-w-md w-full text-center flex flex-col items-center gap-lg">
        {/* Visual Badge */}
        <div className="w-20 h-20 rounded-2xl bg-light-primary/10 text-light-primary flex items-center justify-center border border-light-primary/20 shadow-sm">
          <span className="material-symbols-outlined text-[44px]">search_off</span>
        </div>

        <div className="flex flex-col gap-xs">
          <span className="font-mono text-mono-lg font-bold text-light-primary tracking-wider">
            ERROR 404
          </span>
          <h1 className="font-headline text-headline-lg font-bold text-light-on-surface m-0">
            Page Not Found
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant m-0 mt-xs leading-relaxed">
            The URL you requested does not exist, was moved, or contains a typo.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-sm w-full justify-center pt-xs">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-xs px-lg py-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md font-semibold hover:bg-light-surface-container cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Go Back</span>
          </button>
          <Link
            to={homeRoute}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-xs px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold hover:bg-light-primary-container no-underline transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">home</span>
            <span>Return to Dashboard</span>
          </Link>
        </div>

        <div className="pt-md border-t border-light-outline-variant w-full text-label-sm text-light-on-surface-variant flex items-center justify-center gap-md">
          <Link to="/events" className="text-light-primary hover:underline no-underline">
            Browse Events
          </Link>
          <span>·</span>
          <Link to="/clubs" className="text-light-primary hover:underline no-underline">
            Explore Clubs
          </Link>
          <span>·</span>
          <Link to="/my-profile" className="text-light-primary hover:underline no-underline">
            Help &amp; Support
          </Link>
        </div>
      </div>
    </main>
  );
};

export default NotFound;
