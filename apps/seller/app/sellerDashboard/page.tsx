"use client";

import { useEffect, useState, useMemo, useSyncExternalStore } from "react";
import {
    Wallet,
    ShoppingBag,
    Clock,
    Star,
    Download,
} from "lucide-react";
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { useRouter } from "next/navigation";
import Sidebar from "../../components/Sidebar";
import SellerHeader from "../../components/SellerHeader";
import { apiGet } from "@/lib/api";
import { getCustomerName } from "../../lib/customer";
import { useGetInventoryProductsQuery } from "@/lib/store/api/inventoryApi";
import {
    StatCard,
    PageHeader,
    Badge,
    statusTone,
    Button,
    Card,
    SectionHeader,
} from "@bandhan/ui";

type RevenueDay = { label: string; total: number; height: number };

function subscribeToStorage(callback: () => void) {
    window.addEventListener("storage", callback);
    return () => window.removeEventListener("storage", callback);
}

function getStoredUserName() {
    return localStorage.getItem("userName") || "Seller";
}

export default function SellerDashboard() {
    const router = useRouter();
    const userName = useSyncExternalStore(subscribeToStorage, getStoredUserName, () => "Seller");
    const [availableBalance, setAvailableBalance] = useState<number | null>(null);
    const [dashboardLoadError, setDashboardLoadError] = useState<string | null>(null);
    const [hasLoadedDashboard, setHasLoadedDashboard] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [stats, setStats] = useState<Array<{
        title: string;
        value: string;
        badge?: string;
    }>>([
        { title: "ORDER VALUE", value: "—" },
        { title: "TOTAL ORDERS", value: "—" },
        { title: "PENDING ORDERS", value: "—" },
        { title: "SELLER RATING", value: "—" },
    ]);
    const [recentOrders, setRecentOrders] = useState<Array<{
        id: string;
        customer: string;
        service: string;
        amount: string;
        status: string;
    }>>([]);
    const [dailyRevenue, setDailyRevenue] = useState<RevenueDay[]>([]);
    const [topServices, setTopServices] = useState<Array<{ title: string; sales: string; image?: string }>>([]);
    const [recentActivities, setRecentActivities] = useState<Array<{ text: string; time: string; icon: string }>>([]);
    const { data: inventoryProductsData } = useGetInventoryProductsQuery({ limit: 100 });

    const getSafeImageSrc = (value?: string, fallback = "/Container3.png") => {
        if (typeof value !== "string") return fallback;
        const trimmed = value.trim();
        return trimmed ? trimmed : fallback;
    };

    useEffect(() => {
        const loadDashboard = async () => {
            try {
                const [ordersStats, ordersList, earningsSummary, inventoryProducts] = await Promise.all([
                    apiGet<{ success: boolean; data: { total?: number; pending?: number; confirmed?: number; completed?: number } }>('/orders/stats'),
                    apiGet<{ success: boolean; orders?: Array<Record<string, unknown>> }>('/orders'),
                    apiGet<{ success: boolean; availableBalance?: number }>('/earnings/summary').catch(() => null),
                    Promise.resolve(inventoryProductsData || { products: [] }),
                ]);

                setDashboardLoadError(null);
                const allOrders = Array.isArray(ordersList.orders) ? ordersList.orders : [];
                setAvailableBalance(
                    earningsSummary ? Number(earningsSummary.availableBalance ?? 0) : null,
                );
                const toRecord = (value: unknown): Record<string, unknown> | null =>
                    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

                const totalRevenue = allOrders.reduce((sum, item) => sum + Number(item.amount || 0), 0);

                const products = Array.isArray(inventoryProducts.products) ? inventoryProducts.products : [];
                const avgRating = products.length
                    ? products.reduce((sum, item) => sum + Number(item.rating || 0), 0) / products.length
                    : 0;

                setStats([
                    {
                        title: "ORDER VALUE",
                        value: `₹${Math.round(totalRevenue).toLocaleString()}`,
                        badge: "Live",
                    },
                    {
                        title: "TOTAL ORDERS",
                        value: String(ordersStats.data?.total || 0),
                    },
                    {
                        title: "PENDING ORDERS",
                        value: String(ordersStats.data?.pending || 0),
                    },
                    {
                        title: "SELLER RATING",
                        value: `${avgRating.toFixed(1)} / 5`,
                    },
                ]);

                setRecentOrders(
                    allOrders.slice(0, 5).map((item) => {
                        const orderRecord = item as Record<string, unknown>;
                        const buyer = toRecord(orderRecord.buyerId) || toRecord(orderRecord.customer) || toRecord(orderRecord.user);
                        const customerName = String(
                            orderRecord.customerName ||
                            orderRecord.buyerName ||
                            orderRecord.userName ||
                            buyer?.name ||
                            buyer?.fullName ||
                            "Customer"
                        );
                        return {
                            id: `#ORD-${String(orderRecord._id || orderRecord.id || "").slice(-5)}`,
                            customer: customerName,
                            service: String(orderRecord.service || orderRecord.productName || orderRecord.title || "Order"),
                            amount: `₹${Number(orderRecord.amount || 0).toLocaleString()}`,
                            status:
                                String(orderRecord.orderStatus || orderRecord.status || "pending").toLowerCase() === "confirmed"
                                    ? "Confirmed"
                                    : String(orderRecord.orderStatus || orderRecord.status || "pending").toLowerCase() === "completed"
                                        ? "Completed"
                                        : "Pending",
                        };
                    })
                );

                const dayStarts = Array.from({ length: 7 }, (_, index) => {
                    const date = new Date();
                    date.setHours(0, 0, 0, 0);
                    date.setDate(date.getDate() - (6 - index));
                    return date;
                });
                const dayTotals = dayStarts.map(() => 0);
                allOrders.forEach((o) => {
                    const created = o.createdAt || o.created_at;
                    if (created) {
                        const d = new Date(created as string);
                        d.setHours(0, 0, 0, 0);
                        const dayIndex = dayStarts.findIndex((date) => date.getTime() === d.getTime());
                        if (dayIndex >= 0) dayTotals[dayIndex] += Number(o.amount || 0);
                    }
                });
                const maxDay = Math.max(...dayTotals, 1);
                setDailyRevenue(dayTotals.map((total, index) => ({
                    label: dayStarts[index].toLocaleDateString("en-IN", { weekday: "short" }),
                    total,
                    height: total > 0 ? Math.max(Math.round((total / maxDay) * 120), 4) : 2,
                })));

                const sortedProducts = [...products]
                    .sort((a, b) => Number(b.sales || b.orderCount || 0) - Number(a.sales || a.orderCount || 0))
                    .slice(0, 3);
                setTopServices(
                    sortedProducts.length > 0
                        ? sortedProducts.map((p) => ({
                            title: p.title || p.name || "Service",
                            sales: `${p.sales || p.orderCount || 0} sales`,
                            image: p.images?.[0] || p.image || "",
                        }))
                        : []
                );

                const latestOrders = allOrders.slice(0, 3);
                const activities: Array<{ text: string; time: string; icon: string }> = [];
                latestOrders.forEach((o) => {
                    const status = String(o.orderStatus || o.status || "").toLowerCase();
                    const createdAt = o.createdAt || o.created_at;
                    const createdAtTimestamp = createdAt ? new Date(String(createdAt)).getTime() : Number.NaN;
                    const ageMinutes = Number.isFinite(createdAtTimestamp)
                        ? Math.max(0, Math.floor((Date.now() - createdAtTimestamp) / 60_000))
                        : null;
                    const activityTime = ageMinutes === null
                        ? "Recently"
                        : ageMinutes < 1
                            ? "Just now"
                            : ageMinutes < 60
                                ? `${ageMinutes}m ago`
                                : ageMinutes < 1_440
                                    ? `${Math.floor(ageMinutes / 60)}h ago`
                                    : `${Math.floor(ageMinutes / 1_440)}d ago`;
                    if (status === "completed") {
                        activities.push({
                            text: `Order #ORD-${String(o._id || o.id || "").slice(-5)} completed.`,
                            time: activityTime,
                            icon: "/Container1.png",
                        });
                    } else if (status === "confirmed" || status === "pending") {
                        activities.push({
                            text: `New order from ${getCustomerName(o)}.`,
                            time: activityTime,
                            icon: "/Background2.png",
                        });
                    }
                });
                if (activities.length === 0) {
                    activities.push({
                        text: "No recent activity",
                        time: "",
                        icon: "/Background3.png",
                    });
                }
                setRecentActivities(activities);
            } catch (error) {
                console.error("Failed to load dashboard data", error);
                setDashboardLoadError("Unable to load current order data. Retry to see up-to-date dashboard figures.");
                setAvailableBalance(null);
                setStats([
                    { title: "ORDER VALUE", value: "—" },
                    { title: "TOTAL ORDERS", value: "—" },
                    { title: "PENDING ORDERS", value: "—" },
                    { title: "SELLER RATING", value: "—" },
                ]);
                setRecentOrders([]);
                setTopServices([]);
                setRecentActivities([{ text: "No recent activity", time: "", icon: "/Background3.png" }]);
            } finally {
                setHasLoadedDashboard(true);
            }
        };

        loadDashboard();
    }, [inventoryProductsData, reloadKey]);

    // Modern components
    const iconComponents = useMemo(() => [Wallet, ShoppingBag, Clock, Star], []);

    return (
        <div className="flex min-h-screen bg-[var(--bhn-bg)]">

            {/* SIDEBAR */}
            <Sidebar />

            {/* MAIN */}
            <main className="flex-1">

                <SellerHeader />

                {/* CONTENT */}
                <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-6">

                    {/* TOP */}
                    <PageHeader
                        title={`Namaste, ${userName}`}
                        subtitle="Here's what's happening with your marketplace today."
                        actions={
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                    alert("Report Exported Successfully!");
                                }}
                                icon={<Download size={16} />}
                            >
                                Export Report
                            </Button>
                        }
                    />

                    {dashboardLoadError && (
                        <Card className="mb-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p role="alert" className="text-sm text-[var(--bhn-error-600)]">{dashboardLoadError}</p>
                                <Button variant="secondary" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button>
                            </div>
                        </Card>
                    )}

                    {/* STATS */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-4">

                        {stats.map((item, i) => {
                            const Icon = iconComponents[i];
                            return (
                                <StatCard
                                    key={i}
                                    label={
                                        <>
                                            {item.title}
                                            {item.badge && (
                                                <Badge tone="success" className="ml-2">{item.badge}</Badge>
                                            )}
                                        </>
                                    }
                                    value={item.value}
                                    icon={<Icon key={i} size={18} />}
                                    accent={i === 0}
                                />
                            );
                        })}
                    </div>

                    {/* GRID */}
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

                        {/* LEFT */}
                        <div className="xl:col-span-2 space-y-6">

                            {/* GRAPH */}
                            <Card padded className="p-4">

                                <SectionHeader
                                    title="Revenue Analytics"
                                    actionButtons={[
                                        {
                                            label: "Last 30 Days",
                                            variant: "secondary",
                                            size: "sm",
                                        },
                                    ]}
                                />

                                <div className="h-[240px] w-full" role="img" aria-label="Daily order revenue for the last seven days">
                                    {!hasLoadedDashboard ? (
                                        <p className="w-full text-center text-sm text-[var(--bhn-text-muted)]">Loading revenue…</p>
                                    ) : dailyRevenue.every((day) => day.total === 0) ? (
                                        <p className="w-full text-center text-sm text-[var(--bhn-text-muted)]">No order revenue in the last seven days.</p>
                                    ) : (
                                        <ResponsiveContainer width="100%" height="100%">
                                            <LineChart data={dailyRevenue} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
                                                <CartesianGrid stroke="var(--bhn-border)" strokeDasharray="3 3" vertical={false} />
                                                <XAxis
                                                    dataKey="label"
                                                    axisLine={false}
                                                    tickLine={false}
                                                    tick={{ fill: "var(--bhn-text-muted)", fontSize: 12 }}
                                                />
                                                <YAxis
                                                    width={64}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    tick={{ fill: "var(--bhn-text-muted)", fontSize: 11 }}
                                                    tickFormatter={(value) => `₹${Number(value).toLocaleString("en-IN")}`}
                                                />
                                                <Tooltip
                                                    formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, "Revenue"]}
                                                    contentStyle={{
                                                        background: "var(--bhn-surface)",
                                                        borderColor: "var(--bhn-border)",
                                                        borderRadius: 12,
                                                    }}
                                                />
                                                <Line
                                                    type="monotone"
                                                    dataKey="total"
                                                    name="Revenue"
                                                    stroke="var(--bhn-brand-600)"
                                                    strokeWidth={3}
                                                    dot={{ r: 3, fill: "var(--bhn-brand-600)" }}
                                                    activeDot={{ r: 5 }}
                                                />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    )}
                                </div>
                            </Card>

                            {/* ORDERS */}
                            <Card>

                                <SectionHeader
                                    title="Recent Orders"
                                    actionButtons={[
                                        {
                                            label: "View All",
                                            onClick: () => {},
                                            href: "/orders",
                                            variant: "ghost",
                                            size: "sm",
                                        },
                                    ]}
                                />

                                <div className="bhn-table-wrap border-x-0 border-b-0 rounded-none">

                                    <table className="bhn-table min-w-[700px]">

                                        <thead>
                                            <tr>
                                                <th>ID</th>
                                                <th>CUSTOMER</th>
                                                <th>SERVICE</th>
                                                <th>AMOUNT</th>
                                                <th>STATUS</th>
                                            </tr>
                                        </thead>

                                        <tbody>

                                            {recentOrders.length === 0 && (
                                                <tr>
                                                    <td colSpan={5} className="py-8 text-center text-sm text-[var(--bhn-text-muted)]">
                                                        {hasLoadedDashboard ? "No orders yet. New customer orders will appear here." : "Loading recent orders…"}
                                                    </td>
                                                </tr>
                                            )}
                                            {recentOrders.map((order) => (
                                                <tr key={order.id}>
                                                    <td className="font-semibold text-[var(--bhn-text)]">
                                                        {order.id}
                                                    </td>

                                                    <td className="font-semibold text-[var(--bhn-text)]">
                                                        {order.customer}
                                                    </td>

                                                    <td className="text-[var(--bhn-text-muted)]">
                                                        {order.service}
                                                    </td>

                                                    <td className="font-semibold text-[var(--bhn-text)]">
                                                        {order.amount}
                                                    </td>

                                                    <td>
                                                        <Badge tone={statusTone(order.status)}>
                                                            {order.status}
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            ))}

                                        </tbody>
                                    </table>
                                </div>
                            </Card>
                        </div>

                        {/* RIGHT */}
                        <div className="space-y-6">

                            {/* WALLET */}
                            <Card>

                                <h3 className="text-[24px] font-display text-[var(--bhn-text)] mb-4">
                                    Financial Overview
                                </h3>

                                <p className="uppercase text-xs text-[var(--bhn-text-muted)]">
                                    Wallet Balance
                                </p>

                                <h2 className="text-[42px] font-semibold text-[var(--bhn-text)] mt-1">
                                    {availableBalance === null ? "—" : `₹${availableBalance.toLocaleString("en-IN")}`}
                                </h2>

                                <Button variant="primary" block className="mt-4" onClick={() => router.push("/withdraw")}>
                                    Withdraw Funds
                                </Button>
                            </Card>

                            {/* TOP SERVICES */}
                            <Card padded>

                                <h3 className="text-[24px] font-display text-[var(--bhn-text)] mb-5">
                                    Top Products
                                </h3>

                                <div className="space-y-5">

                                    {(topServices.length > 0 ? topServices : [
                                        { title: "No products yet", sales: "", image: "" },
                                    ]).map((item, i) => (
                                        <button
                                            key={i}
                                            className="w-full flex items-center justify-between hover:bg-[var(--bhn-surface-3)] rounded-xl p-2 transition"
                                        >
                                            <div className="flex items-center gap-4">

                                                <img
                                                    src={getSafeImageSrc(item.image, "/Container3.png")}
                                                    alt={item.title || "Service preview"}
                                                    className="w-12 h-12 rounded-xl object-cover"
                                                />

                                                <div className="text-left">
                                                    <p className="font-medium text-[var(--bhn-text)]">
                                                        {item.title}
                                                    </p>

                                                    <p className="text-sm text-[var(--bhn-text-muted)]">
                                                        {item.sales}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className="text-[var(--bhn-text-soft)]">↗</span>
                                        </button>
                                    ))}
                                </div>
                            </Card>

                            {/* ACTIVITY */}
                            <Card padded>

                                <h3 className="text-[24px] font-display text-[var(--bhn-text)] mb-6">
                                    Recent Activity
                                </h3>

                                <div className="space-y-6">

                                    {recentActivities.map((act, i) => (
                                        <div key={i} className="flex gap-4">
                                            <div className="w-8 h-8 rounded-lg bg-[var(--bhn-brand-50)] flex items-center justify-center flex-shrink-0">
                                                <img src={getSafeImageSrc(act.icon, "/Background3.png")} alt="Activity icon" className="w-6 h-6" />
                                            </div>

                                            <div>
                                                <p className="text-[var(--bhn-text)] font-medium">
                                                    {act.text}
                                                </p>

                                                {act.time && (
                                                    <p className="text-sm text-[var(--bhn-text-muted)]">
                                                        {act.time}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>

                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
