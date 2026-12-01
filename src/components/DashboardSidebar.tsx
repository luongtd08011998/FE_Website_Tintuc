"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  AppBar,
  Typography,
  IconButton,
  Avatar,
  Tooltip,
  Collapse,
  Divider,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import DashboardIcon from "@mui/icons-material/Dashboard";
import PeopleIcon from "@mui/icons-material/People";
import BusinessIcon from "@mui/icons-material/Business";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import LockIcon from "@mui/icons-material/Lock";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import DescriptionIcon from "@mui/icons-material/Description";
import CategoryIcon from "@mui/icons-material/Category";
import ArticleIcon from "@mui/icons-material/Article";
import ForumIcon from "@mui/icons-material/Forum";
import ChatIcon from "@mui/icons-material/Chat";
import LogoutIcon from "@mui/icons-material/Logout";
import PermMediaIcon from "@mui/icons-material/PermMedia";
import ReceiptIcon from "@mui/icons-material/Receipt";
import NotificationsIcon from "@mui/icons-material/Notifications";
import DevicesIcon from "@mui/icons-material/Devices";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import GroupIcon from "@mui/icons-material/Group";
import NewspaperIcon from "@mui/icons-material/Newspaper";
import SupportAgentIcon from "@mui/icons-material/SupportAgent";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useAuthStore } from "@/lib/store";
import { authService } from "@/services/auth";
import { getFileUrl } from "@/services/file";
import { useAdminUnreadChatCount } from "@/hooks/useAdminUnreadChatCount";

const DRAWER_WIDTH = 260;

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

interface NavGroup {
  key: string;
  label: string;
  icon: React.ReactNode;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    key: "users",
    label: "Quản lý người dùng",
    icon: <GroupIcon />,
    items: [
      { label: "Người dùng", href: "/dashboard/users", icon: <PeopleIcon /> },
      { label: "Công ty", href: "/dashboard/companies", icon: <BusinessIcon /> },
      { label: "Vai trò", href: "/dashboard/roles", icon: <AdminPanelSettingsIcon /> },
      { label: "Quyền", href: "/dashboard/permissions", icon: <LockIcon /> },
    ],
  },
  {
    key: "articles",
    label: "Bài viết",
    icon: <NewspaperIcon />,
    items: [
      { label: "Danh mục", href: "/dashboard/categories", icon: <CategoryIcon /> },
      { label: "Bài viết", href: "/dashboard/articles", icon: <ArticleIcon /> },
      { label: "Tag", href: "/dashboard/tags", icon: <LocalOfferIcon /> },
      { label: "Tài liệu", href: "/dashboard/documents", icon: <DescriptionIcon /> },
      { label: "Thư viện Media", href: "/dashboard/media", icon: <PermMediaIcon /> },
    ],
  },
  {
    key: "customer",
    label: "Chăm sóc khách hàng",
    icon: <SupportAgentIcon />,
    items: [
      { label: "Chat trực tuyến", href: "/dashboard/chat", icon: <ChatIcon /> },
      { label: "Phản hồi", href: "/dashboard/feedbacks", icon: <ForumIcon /> },
      { label: "Thông báo", href: "/dashboard/notifications", icon: <NotificationsIcon /> },
      { label: "Thiết bị KH", href: "/dashboard/customer-devices", icon: <DevicesIcon /> },
    ],
  },
  {
    key: "invoices",
    label: "Quản lý Hóa đơn",
    icon: <ReceiptIcon />,
    items: [
      { label: "Tất cả hóa đơn", href: "/dashboard/invoices", icon: <ReceiptIcon /> },
      { label: "Theo dõi thu cước", href: "/dashboard/invoices/unpaid", icon: <NotificationsActiveIcon /> },
      { label: "Lịch sử thanh toán", href: "/dashboard/invoices/paid", icon: <CheckCircleIcon /> },
      { label: "Hóa đơn biến động", href: "/dashboard/invoices/adjusted", icon: <WarningAmberIcon /> },
    ],
  },
];

export default function DashboardSidebar({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, sidebarOpen, setSidebarOpen, logout, accessToken } =
    useAuthStore();
  const { unreadConversationsCount, totalUnreadMessagesCount } =
    useAdminUnreadChatCount();
  const isChatWorkspace = pathname.startsWith("/dashboard/chat");

  const activeHref = useMemo(() => {
    let bestMatch = "";
    for (const g of navGroups) {
      for (const item of g.items) {
        if (pathname === item.href || pathname.startsWith(item.href + "/")) {
          if (item.href.length > bestMatch.length) {
            bestMatch = item.href;
          }
        }
      }
    }
    return bestMatch;
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return activeHref === href;
  };

  const expanded = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const g of navGroups) {
      if (g.items.some((item) => isActive(item.href))) {
        map[g.key] = true;
      }
    }
    return map;
  }, [pathname]);

  const [manualExpand, setManualExpand] = useState<Record<string, boolean>>({});

  const isOpen = (key: string) => manualExpand[key] ?? expanded[key] ?? false;

  const toggleGroup = (key: string) => {
    setManualExpand((prev) => ({ ...prev, [key]: !isOpen(key) }));
  };

  useEffect(() => {
    const token =
      accessToken ??
      (typeof window !== "undefined"
        ? localStorage.getItem("accessToken")
        : null);
    if (!token) {
      router.push("/login");
    }
  }, [accessToken, router]);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore
    } finally {
      logout();
      router.push("/login");
    }
  };

  const drawer = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Logo */}
      <Box
        sx={{
          pt: 2.5,
          pb: 1.5,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 1,
        }}
      >
        <Box
          component="img"
          src="/logocty1.jpg"
          alt="Logo công ty"
          sx={{ width: 48, height: 48, objectFit: "contain", display: "block" }}
        />
        <Typography
          variant="caption"
          fontWeight={700}
          color="primary"
          textAlign="center"
          lineHeight={1.3}
          px={1.5}
          fontSize={11}
        >
          CÔNG TY TNHH CẤP NƯỚC TÓC TIÊN
        </Typography>
      </Box>

      <Divider />

      <List sx={{ flex: 1, px: 1, py: 1 }}>
        {/* Dashboard */}
        <ListItem disablePadding sx={{ mb: 0.5 }}>
          <ListItemButton
            component={Link}
            href="/dashboard"
            selected={isActive("/dashboard")}
            onClick={() => setSidebarOpen(false)}
            sx={{
              borderRadius: 1.5,
              py: 1,
              "&.Mui-selected": {
                bgcolor: "primary.main",
                color: "white",
                "& .MuiListItemIcon-root": { color: "white" },
                "&:hover": { bgcolor: "primary.dark" },
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>
              <DashboardIcon sx={{ fontSize: 20 }} />
            </ListItemIcon>
            <ListItemText
              primary="Dashboard"
              primaryTypographyProps={{ fontWeight: 600, fontSize: 14 }}
            />
          </ListItemButton>
        </ListItem>

        {/* Collapsible groups */}
        {navGroups.map((group) => {
          const groupActive = group.items.some((item) => isActive(item.href));
          const open = isOpen(group.key);

          return (
            <Box key={group.key} sx={{ mb: 0.5 }}>
              <ListItemButton
                onClick={() => toggleGroup(group.key)}
                sx={{
                  borderRadius: 1.5,
                  py: 0.75,
                  px: 1.5,
                  color: groupActive ? "primary.main" : "text.secondary",
                  "&:hover": { bgcolor: "action.hover" },
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 36,
                    color: groupActive ? "primary.main" : "text.secondary",
                  }}
                >
                  {group.icon}
                </ListItemIcon>
                <ListItemText
                  primary={group.label}
                  primaryTypographyProps={{
                    fontWeight: 600,
                    fontSize: 11,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                  }}
                />
                {group.key === "customer" &&
                  !open &&
                  unreadConversationsCount > 0 && (
                    <Box
                      sx={{
                        bgcolor: "error.main",
                        color: "white",
                        borderRadius: "999px",
                        px: 0.8,
                        py: 0.1,
                        fontSize: 11,
                        fontWeight: 700,
                        mr: 0.5,
                        lineHeight: 1.4,
                      }}
                    >
                      {unreadConversationsCount > 99
                        ? "99+"
                        : unreadConversationsCount}
                    </Box>
                  )}
                {open ? (
                  <ExpandLessIcon sx={{ fontSize: 18 }} />
                ) : (
                  <ExpandMoreIcon sx={{ fontSize: 18 }} />
                )}
              </ListItemButton>

              <Collapse in={open} timeout="auto" unmountOnExit={false}>
                <List disablePadding>
                  {group.items.map((item) => (
                    <ListItem key={item.href} disablePadding>
                      <ListItemButton
                        component={Link}
                        href={item.href}
                        selected={isActive(item.href)}
                        onClick={() => setSidebarOpen(false)}
                        sx={{
                          ml: 1.5,
                          borderRadius: 1.5,
                          py: 0.6,
                          "&.Mui-selected": {
                            bgcolor: "primary.main",
                            color: "white",
                            "& .MuiListItemIcon-root": { color: "white" },
                            "&:hover": { bgcolor: "primary.dark" },
                          },
                        }}
                      >
                        <ListItemIcon sx={{ minWidth: 32 }}>
                          {item.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={item.label}
                          primaryTypographyProps={{ fontSize: 13.5 }}
                        />
                        {item.href === "/dashboard/chat" &&
                          totalUnreadMessagesCount > 0 && (
                            <Box
                              sx={{
                                bgcolor: isActive(item.href)
                                  ? "white"
                                  : "error.main",
                                color: isActive(item.href)
                                  ? "error.main"
                                  : "white",
                                borderRadius: "999px",
                                minWidth: 22,
                                px: 0.75,
                                py: 0.15,
                                fontSize: 11,
                                fontWeight: 700,
                                textAlign: "center",
                                lineHeight: 1.4,
                              }}
                            >
                              {totalUnreadMessagesCount > 99
                                ? "99+"
                                : totalUnreadMessagesCount}
                            </Box>
                          )}
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              </Collapse>
            </Box>
          );
        })}
      </List>

      {/* User info */}
      {user && (
        <Box
          sx={{
            px: 2,
            py: 1.5,
            borderTop: "1px solid",
            borderColor: "divider",
            display: "flex",
            alignItems: "center",
            gap: 1.5,
          }}
        >
          <Avatar
            src={user.avatar ? getFileUrl(user.avatar) : undefined}
            sx={{ width: 36, height: 36, bgcolor: "primary.main", fontSize: 14 }}
          >
            {user.name.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ overflow: "hidden" }}>
            <Typography variant="body2" fontWeight={600} noWrap>
              {user.name}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {user.roles?.[0]?.name ?? "Super Admin"}
            </Typography>
          </Box>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { sm: `${DRAWER_WIDTH}px` },
          bgcolor: "background.paper",
          color: "text.primary",
          boxShadow: 1,
        }}
      >
        <Toolbar>
          <IconButton
            edge="start"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            sx={{ mr: 2, display: { sm: "none" } }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ flexGrow: 1 }} />
          {user && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Avatar
                src={user.avatar ? getFileUrl(user.avatar) : undefined}
                sx={{ width: 32, height: 32, bgcolor: "primary.main", fontSize: 14 }}
              >
                {user.name.charAt(0).toUpperCase()}
              </Avatar>
              <Typography variant="body2" fontWeight={500}>
                {user.name}
              </Typography>
            </Box>
          )}
          <Tooltip title="Đăng xuất">
            <IconButton onClick={handleLogout} sx={{ ml: 1 }}>
              <LogoutIcon />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { sm: DRAWER_WIDTH }, flexShrink: { sm: 0 } }}>
        <Drawer
          variant="temporary"
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", sm: "none" },
            "& .MuiDrawer-paper": { width: DRAWER_WIDTH },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: "none", sm: "block" },
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              boxSizing: "border-box",
              borderRight: "1px solid",
              borderColor: "divider",
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: isChatWorkspace ? 1.5 : 3,
          width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
          bgcolor: "background.default",
          height: "100%",
          overflowY: isChatWorkspace ? "hidden" : "auto",
          display: isChatWorkspace ? "flex" : "block",
          flexDirection: "column",
        }}
      >
        <Toolbar />
        {children}
      </Box>
    </Box>
  );
}
