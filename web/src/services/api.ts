import {
  BaseQueryFn,
  createApi,
  FetchArgs,
  fetchBaseQuery,
  FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import type { Dispatch } from '@reduxjs/toolkit';
import { AuthState, sessionEnded, sessionStarted } from '../features/auth/authSlice';
import type {
  Activity,
  ApiErrorBody,
  AssignableUser,
  AuthResponse,
  Board,
  CursorPage,
  FollowUps,
  Invite,
  InviteStatus,
  Lead,
  LeadFilters,
  LeadInput,
  LeadStage,
  LoggedActivityType,
  Overview,
  Paged,
  Role,
  User,
  UserStatus,
} from './types';

/** Rows per page on the Leads list. */
export const LEADS_PAGE_SIZE = 10;
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  credentials: 'include',
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as { auth: AuthState }).auth.accessToken;
    if (token) headers.set('authorization', `Bearer ${token}`);
    // Required by the server on cookie-authenticated routes (CSRF defence).
    headers.set('x-requested-with', 'lead-pulse');
    return headers;
  },
});

/** One refresh at a time: parallel 401s wait for the same refresh instead of reusing a rotated token. */
let refreshing: Promise<boolean> | null = null;

export function refreshSession(
  dispatch: Dispatch,
  api: Parameters<BaseQueryFn>[1] | null = null,
): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const result = await rawBaseQuery(
        { url: '/auth/refresh', method: 'POST' },
        api ??
          ({
            dispatch,
            getState: () => ({ auth: { accessToken: null } }),
            signal: new AbortController().signal,
          } as never),
        {},
      );
      if (result.data) {
        dispatch(sessionStarted(result.data as AuthResponse));
        return true;
      }
      dispatch(sessionEnded());
      return false;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

const errorCode = (error: FetchBaseQueryError | undefined) =>
  (error?.data as ApiErrorBody | undefined)?.error?.code;

/** On an expired access token: refresh once (rotating the cookie), then retry the request. */
const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extra,
) => {
  let result = await rawBaseQuery(args, api, extra);
  const url = typeof args === 'string' ? args : args.url;
  if (
    result.error?.status === 401 &&
    errorCode(result.error) === 'UNAUTHENTICATED' &&
    !url.startsWith('/auth/')
  ) {
    if (await refreshSession(api.dispatch, api)) {
      result = await rawBaseQuery(args, api, extra);
    } else {
      api.dispatch(apiSlice.util.resetApiState());
    }
  }
  return result;
};

const clean = <T extends object>(params: T) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0),
    ),
  );

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Lead', 'LeadList', 'FollowUps', 'Board', 'Overview', 'Timeline', 'Users', 'Invites'],
  endpoints: (build) => ({
    // ---- auth ----
    login: build.mutation<AuthResponse, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    signup: build.mutation<AuthResponse, { name: string; email: string; password: string }>({
      query: (body) => ({ url: '/auth/signup', method: 'POST', body }),
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    logoutAll: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout-all', method: 'POST' }),
    }),

    // ---- users & invites ----
    listUsers: build.query<
      Paged<User>,
      { page?: number; role?: Role; status?: UserStatus; q?: string }
    >({
      query: (params) => ({ url: '/users', params: clean({ limit: 50, sort: 'name', ...params }) }),
      providesTags: ['Users'],
    }),
    assignableUsers: build.query<AssignableUser[], void>({
      query: () => '/users/assignable',
      providesTags: ['Users'],
    }),
    changeRole: build.mutation<User, { id: string; role: Role }>({
      query: ({ id, role }) => ({ url: `/users/${id}/role`, method: 'PATCH', body: { role } }),
      invalidatesTags: ['Users'],
    }),
    changeStatus: build.mutation<User, { id: string; status: UserStatus }>({
      query: ({ id, status }) => ({
        url: `/users/${id}/status`,
        method: 'PATCH',
        body: { status },
      }),
      invalidatesTags: ['Users'],
    }),
    listInvites: build.query<Paged<Invite>, { status?: InviteStatus }>({
      query: (params) => ({ url: '/invites', params: clean({ limit: 50, ...params }) }),
      providesTags: ['Invites'],
    }),
    createInvite: build.mutation<Invite, { email: string; role: Role }>({
      query: (body) => ({ url: '/invites', method: 'POST', body }),
      invalidatesTags: ['Invites'],
    }),
    updateInvite: build.mutation<Invite, { id: string; role: Role }>({
      query: ({ id, role }) => ({ url: `/invites/${id}`, method: 'PATCH', body: { role } }),
      invalidatesTags: ['Invites'],
    }),
    cancelInvite: build.mutation<void, string>({
      query: (id) => ({ url: `/invites/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Invites'],
    }),

    // ---- leads ----
    listLeads: build.query<Paged<Lead>, LeadFilters & { page: number; sort?: string }>({
      query: (params) => ({ url: '/leads', params: clean({ limit: LEADS_PAGE_SIZE, ...params }) }),
      providesTags: ['LeadList'],
    }),
    board: build.query<Board, LeadFilters>({
      query: (params) => ({ url: '/leads/board', params: clean(params) }),
      providesTags: ['Board'],
    }),
    getLead: build.query<Lead, string>({
      query: (id) => `/leads/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Lead', id }],
    }),
    followUps: build.query<FollowUps, { assigneeId?: string }>({
      query: (params) => ({ url: '/dashboard/follow-ups', params: clean(params) }),
      providesTags: ['FollowUps'],
    }),
    overview: build.query<Overview, void>({
      query: () => '/overview',
      providesTags: ['Overview'],
    }),
    createLead: build.mutation<Lead, LeadInput>({
      query: (body) => ({ url: '/leads', method: 'POST', body }),
      invalidatesTags: ['LeadList', 'Board', 'FollowUps', 'Overview'],
    }),
    updateLead: build.mutation<Lead, { id: string; version: number } & Partial<LeadInput>>({
      query: ({ id, ...body }) => ({ url: `/leads/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Lead', id },
        'LeadList',
        'Board',
        'FollowUps',
        'Overview',
      ],
    }),
    changeStage: build.mutation<
      Lead,
      {
        id: string;
        version: number;
        stage: LeadStage;
        nextFollowUpDate?: string;
        lostReason?: string;
      }
    >({
      query: ({ id, ...body }) => ({ url: `/leads/${id}/stage`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Lead', id },
        { type: 'Timeline', id },
        'LeadList',
        'Board',
        'FollowUps',
        'Overview',
      ],
    }),
    reopenLead: build.mutation<
      Lead,
      { id: string; version: number; stage: LeadStage; nextFollowUpDate: string }
    >({
      query: ({ id, ...body }) => ({ url: `/leads/${id}/reopen`, method: 'POST', body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Lead', id },
        { type: 'Timeline', id },
        'LeadList',
        'Board',
        'FollowUps',
        'Overview',
      ],
    }),
    setAssignees: build.mutation<Lead, { id: string; version: number; assigneeIds: string[] }>({
      query: ({ id, ...body }) => ({ url: `/leads/${id}/assignees`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Lead', id },
        { type: 'Timeline', id },
        'LeadList',
        'Board',
        'FollowUps',
      ],
    }),
    archiveLead: build.mutation<Lead, { id: string; version: number }>({
      query: ({ id, version }) => ({
        url: `/leads/${id}/archive`,
        method: 'POST',
        body: { version },
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Lead', id },
        'LeadList',
        'Board',
        'FollowUps',
        'Overview',
      ],
    }),

    // ---- activities ----
    timeline: build.infiniteQuery<
      CursorPage<Activity>,
      { leadId: string; kind?: 'PERSON' | 'SYSTEM' },
      string | null
    >({
      infiniteQueryOptions: {
        initialPageParam: null,
        getNextPageParam: (lastPage) => lastPage.meta.nextCursor,
      },
      query: ({ queryArg, pageParam }) => ({
        url: `/leads/${queryArg.leadId}/activities`,
        params: clean({ limit: 20, kind: queryArg.kind, cursor: pageParam ?? undefined }),
      }),
      providesTags: (_r, _e, { leadId }) => [{ type: 'Timeline', id: leadId }],
    }),
    logActivity: build.mutation<
      Activity,
      {
        leadId: string;
        type: LoggedActivityType;
        summary: string;
        occurredAt?: string;
        nextFollowUpDate?: string;
      }
    >({
      query: ({ leadId, ...body }) => ({
        url: `/leads/${leadId}/activities`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_r, _e, { leadId }) => [
        { type: 'Timeline', id: leadId },
        { type: 'Lead', id: leadId },
        'LeadList',
        'Board',
        'FollowUps',
      ],
    }),
  }),
});

export const {
  useLoginMutation,
  useSignupMutation,
  useLogoutMutation,
  useLogoutAllMutation,
  useListUsersQuery,
  useAssignableUsersQuery,
  useChangeRoleMutation,
  useChangeStatusMutation,
  useListInvitesQuery,
  useCreateInviteMutation,
  useUpdateInviteMutation,
  useCancelInviteMutation,
  useListLeadsQuery,
  useBoardQuery,
  useGetLeadQuery,
  useFollowUpsQuery,
  useOverviewQuery,
  useCreateLeadMutation,
  useUpdateLeadMutation,
  useChangeStageMutation,
  useReopenLeadMutation,
  useSetAssigneesMutation,
  useArchiveLeadMutation,
  useTimelineInfiniteQuery,
  useLogActivityMutation,
} = apiSlice;
