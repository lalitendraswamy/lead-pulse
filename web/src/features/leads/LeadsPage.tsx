import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  ErrorBanner,
  Page,
  PageHeader,
  Pagination,
  Spinner,
} from '../../components/ui';
import { useListLeadsQuery } from '../../services/api';
import type { LeadFilters } from '../../services/types';
import { toUiError } from '../../utils/errors';
import { useDebounced } from '../../utils/useDebounced';
import { LeadFiltersBar } from './LeadFiltersBar';
import { LeadRow } from './LeadRow';

const SORTS = [
  { value: '-updatedAt', label: 'Recently updated' },
  { value: 'nextFollowUpDate', label: 'Next follow-up' },
  { value: 'businessName', label: 'Business name' },
  { value: '-createdAt', label: 'Newest' },
];

export function LeadsPage() {
  const [filters, setFilters] = useState<LeadFilters>({});
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-updatedAt');
  const debounced = useDebounced(filters);
  const { data, isFetching, isLoading, error, refetch } = useListLeadsQuery({
    ...debounced,
    page,
    sort,
  });

  // A new page or filter starts at the top of the list, not wherever the last one was scrolled to.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [page, sort, debounced]);

  return (
    <Page fill>
      <PageHeader
        title="Leads"
        subtitle={data ? `${data.meta.total} lead${data.meta.total === 1 ? '' : 's'}` : undefined}
        actions={
          <>
            <select
              className="input !w-48"
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <Link to="/leads/new" className="btn-primary">
              + New lead
            </Link>
          </>
        }
      />
      <LeadFiltersBar
        value={filters}
        onChange={(f) => {
          setFilters(f);
          setPage(1);
        }}
      />
      <ErrorBanner error={toUiError(error)} onRetry={refetch} />
      {isLoading && <Spinner />}
      {data &&
        (data.data.length ? (
          <div className="card panel lg:flex-1">
            <div
              ref={listRef}
              className={`scroll-area min-h-0 flex-1 transition-opacity ${isFetching ? 'opacity-60' : ''}`}
            >
              {data.data.map((lead) => (
                <LeadRow key={lead.id} lead={lead} />
              ))}
            </div>
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              total={data.meta.total}
              limit={data.meta.limit}
              onPage={setPage}
            />
          </div>
        ) : (
          <EmptyState title="No leads match these filters">
            <button
              type="button"
              className="text-brand-600 hover:underline"
              onClick={() => {
                setFilters({});
                setPage(1);
              }}
            >
              Clear all filters
            </button>
          </EmptyState>
        ))}
    </Page>
  );
}
