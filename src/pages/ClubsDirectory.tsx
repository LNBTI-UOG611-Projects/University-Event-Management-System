import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { ClubItem } from '../types';
import { ClubLogo } from '../components/ClubLogo';
import { StatusChip } from '../components/StatusChip';
import { CardGridSkeleton } from '../components/LoadingSkeleton';
import { getClubBrand } from '../utils/clubLogos';

export const ClubsDirectory: React.FC = () => {
  const { user } = useAuth();
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const loadClubs = async () => {
    try {
      const list = await dataService.getClubs();
      setClubs(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClubs();
  }, []);

  const handleJoin = async (club: ClubItem) => {
    if (!user) return;
    setJoiningId(club.id);
    try {
      await dataService.joinClub(club, {
        id: user.id,
        name: user.name,
        email: user.email,
        studentId: user.student_id || 'UG/2024/0000',
        faculty: user.faculty,
      });
      setFeedback(`Application sent to ${club.name}. Club officer review is pending.`);
      await loadClubs();
    } finally {
      setJoiningId(null);
    }
  };

  const categories = ['All', 'Technical', 'Sports', 'Cultural', 'Academic', 'Community Service'];
  const filtered = clubs.filter((c) => {
    const matchSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchCat = category === 'All' || c.category === category;
    return matchSearch && matchCat;
  });

  return (
    <AppLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              Clubs &amp; Societies Directory
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Explore officially chartered student societies, executive committees, and membership opportunities.
            </p>
          </div>
          <Link
            to="/my-memberships"
            className="px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold no-underline w-fit"
          >
            My Memberships →
          </Link>
        </header>

        {feedback && (
          <div className="p-md rounded bg-success-container/30 border border-success text-on-success-container font-body text-body-md">
            {feedback}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-md items-stretch md:items-center justify-between">
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search societies by name or focus..."
            className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest md:w-80 font-body text-body-md"
          />
          <div className="flex flex-wrap gap-xs">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer ${
                  category === cat
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <CardGridSkeleton count={6} columns={3} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-lg">
            {filtered.map((club) => {
              const brand = getClubBrand(club);
              return (
                <article
                  key={club.id}
                  className="group bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-outline rounded-md overflow-hidden flex flex-col justify-between transition-colors"
                >
                  {/* Neutral Gallery Logo Stage */}
                  <Link
                    to={`/clubs/${club.id}`}
                    className="relative h-36 bg-light-surface-container-low flex items-center justify-center no-underline overflow-hidden border-b border-light-outline-variant"
                    aria-label={`Open ${club.name}`}
                  >
                    <span aria-hidden="true" className={`absolute top-0 left-0 right-0 h-0.5 ${brand.accentBar}`} />
                    <div className="absolute top-3 right-3">
                      <StatusChip label={club.status} status={club.status} />
                    </div>

                    <ClubLogo
                      id={club.id}
                      name={club.name}
                      category={club.category}
                      logoUrl={club.logo_url}
                      size="xl"
                      highlighted
                      className="transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                    />
                  </Link>

                  {/* Minimal Card Body */}
                  <div className="px-lg pt-md pb-sm text-center flex flex-col items-center gap-1">
                    <Link
                      to={`/clubs/${club.id}`}
                      className="font-title text-title-lg text-light-on-surface hover:text-light-primary font-bold no-underline transition-colors line-clamp-1"
                    >
                      {club.name}
                    </Link>
                    <div className="flex items-center justify-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
                      <span className="text-light-primary font-semibold">{club.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{club.member_count} members</span>
                    </div>
                  </div>

                  {/* Clean Action Footer */}
                  <div className="px-lg py-sm mt-xs border-t border-light-outline-variant flex items-center justify-between gap-sm">
                    <Link
                      to={`/clubs/${club.id}`}
                      className="font-label text-label-md text-light-on-surface-variant hover:text-light-primary font-semibold no-underline transition-colors"
                    >
                      Profile →
                    </Link>

                    {club.status === 'Not Joined' || club.status === 'Following' ? (
                      <button
                        type="button"
                        disabled={joiningId === club.id}
                        onClick={() => handleJoin(club)}
                        className="px-md py-1.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm font-semibold border-0 cursor-pointer transition-colors"
                      >
                        {joiningId === club.id ? 'Applying...' : 'Join Club'}
                      </button>
                    ) : (
                      <span className="font-label text-label-sm text-light-on-surface-variant font-medium">
                        {club.annual_fee > 0 ? `LKR ${club.annual_fee}/yr` : 'Free'}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </AppLayout>
  );
};

export default ClubsDirectory;
