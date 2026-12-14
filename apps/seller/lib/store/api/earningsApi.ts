import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api";

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

interface EarningsSummary {
  totalEarnings: number;
  totalCommission: number;
  netEarnings: number;
  pendingPayout: number;
}

interface Earning {
  _id: string;
  sellerId?: string;
  transactionId?: string;
  amount?: number;
  commission?: number;
  net?: number;
  orderId?: string;
  status?: string;
  createdAt: string;
}

interface Payout {
  _id: string;
  sellerId?: string;
  period?: string;
  netPayable?: number;
  status?: string;
  paymentMethod?: string;
  transactionId?: string;
  createdAt: string;
}

export const earningsApi = createApi({
  reducerPath: "earningsApi",
  baseQuery: fetchBaseQuery({
    baseUrl: API_BASE_URL,
    prepareHeaders: (headers) => {
      if (typeof window !== "undefined") {
        const token = localStorage.getItem("sellerToken");
        if (token) headers.set("Authorization", `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ["Earning", "Payout"],
  endpoints: (builder) => ({
    getEarnings: builder.query<ApiResponse<Earning[]>, void>({
      query: () => ({ url: "/earnings/transactions", method: "GET" }),
      transformResponse: (response: { success: boolean; transactions: Earning[] }) => ({
        success: response.success,
        data: response.transactions,
      }),
      providesTags: [{ type: "Earning", id: "LIST" }],
    }),

    getEarningsSummary: builder.query<
      ApiResponse<EarningsSummary>,
      void
    >({
      query: () => ({ url: "/earnings/summary", method: "GET" }),
      transformResponse: (response: {
        success: boolean;
        totalEarnings: number;
        commission: number;
        availableBalance: number;
        pendingPayouts: number;
      }) => ({
        success: response.success,
        data: {
          totalEarnings: response.totalEarnings,
          totalCommission: response.commission,
          netEarnings: response.availableBalance,
          pendingPayout: response.pendingPayouts,
        },
      }),
      providesTags: [{ type: "Earning", id: "SUMMARY" }],
    }),

    getPayouts: builder.query<ApiResponse<Payout[]>, void>({
      query: () => ({
        url: "/settlements",
        method: "GET",
      }),
      providesTags: [{ type: "Payout", id: "LIST" }],
    }),

    requestPayout: builder.mutation<ApiResponse<Payout>, { amount: number; method: string; idempotencyKey: string }>({
      query: (body) => ({
        url: "/earnings/withdraw",
        method: "POST",
        body: {
          amount: body.amount,
          paymentMethod: body.method,
          idempotencyKey: body.idempotencyKey,
        },
      }),
      invalidatesTags: [{ type: "Payout", id: "LIST" }, { type: "Earning", id: "SUMMARY" }],
    }),
  }),
});

export const {
  useGetEarningsQuery,
  useGetEarningsSummaryQuery,
  useGetPayoutsQuery,
  useRequestPayoutMutation,
} = earningsApi;
