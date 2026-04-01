import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios";

const API_BASE_URL: string = (import.meta as any).env?.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

api.interceptors.response.use(
  (res: AxiosResponse) => res,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (!["/login", "/register"].includes(window.location.pathname)) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  register: (data: any) => api.post("/auth/register", data),
  login: (data: any) => api.post("/auth/login", data),
  getMe: () => api.get("/auth/me"),
  updateProfile: (data: any) => api.put("/auth/profile", data),
  changePassword: (data: any) => api.put("/auth/change-password", data),
  logout: () => api.post("/auth/logout"),
};

export const usersAPI = {
  getAll: (params?: any) => api.get("/users", { params }),
  getById: (id: string) => api.get(`/users/${id}`),
  update: (id: string, data: any) => api.put(`/users/${id}`, data),
  getMentors: (params?: any) => api.get("/users/role/mentors", { params }),
};

export const communitiesAPI = {
  getAll: (params?: any) => api.get("/communities", { params }),
  getById: (id: string) => api.get(`/communities/${id}`),
  create: (data: any) => api.post("/communities", data),
  update: (id: string, data: any) => api.put(`/communities/${id}`, data),
  delete: (id: string) => api.delete(`/communities/${id}`),
  join: (id: string) => api.post(`/communities/${id}/join`),
  leave: (id: string) => api.post(`/communities/${id}/leave`),
  getPosts: (id: string, params?: any) => api.get(`/communities/${id}/posts`, { params }),
  getMyCommunities: () => api.get("/communities/user/my-communities"),
};

export const eventsAPI = {
  getAll: (params?: any) => api.get("/events", { params }),
  getById: (id: string) => api.get(`/events/${id}`),
  create: (data: any) => api.post("/events", data),
  update: (id: string, data: any) => api.put(`/events/${id}`, data),
  delete: (id: string) => api.delete(`/events/${id}`),
  rsvp: (id: string, data?: any) => api.post(`/events/${id}/rsvp`, data || { status: "going" }),
  cancelRsvp: (id: string) => api.delete(`/events/${id}/rsvp`),
  getUpcoming: () => api.get("/events/user/upcoming"),
};

export const studyGroupsAPI = {
  getAll: (params?: any) => api.get("/study-groups", { params }),
  getById: (id: string) => api.get(`/study-groups/${id}`),
  create: (data: any) => api.post("/study-groups", data),
  update: (id: string, data: any) => api.put(`/study-groups/${id}`, data),
  delete: (id: string) => api.delete(`/study-groups/${id}`),
  join: (id: string) => api.post(`/study-groups/${id}/join`),
  leave: (id: string) => api.post(`/study-groups/${id}/leave`),
  addResource: (id: string, data: any) => api.post(`/study-groups/${id}/resources`, data),
  updateGoals: (id: string, data: any) => api.put(`/study-groups/${id}/goals`, data),
};

export const mentorshipAPI = {
  getMentors: (params?: any) => api.get("/mentorship/mentors", { params }),
  getMyConnections: () => api.get("/mentorship/my-connections"),
  request: (data: any) => api.post("/mentorship/request", data),
  respond: (id: string, data: any) => api.put(`/mentorship/${id}/respond`, data),
  addSession: (id: string, data: any) => api.post(`/mentorship/${id}/sessions`, data),
  updateGoals: (id: string, data: any) => api.put(`/mentorship/${id}/goals`, data),
  submitFeedback: (id: string, data: any) => api.post(`/mentorship/${id}/feedback`, data),
  complete: (id: string) => api.put(`/mentorship/${id}/complete`),
};

export const resourcesAPI = {
  getAll: (params?: any) => api.get("/resources", { params }),
  getById: (id: string) => api.get(`/resources/${id}`),
  create: (data: any) => api.post("/resources", data),
  update: (id: string, data: any) => api.put(`/resources/${id}`, data),
  delete: (id: string) => api.delete(`/resources/${id}`),
  like: (id: string) => api.post(`/resources/${id}/like`),
  download: (id: string) => api.post(`/resources/${id}/download`),
  addReview: (id: string, data: any) => api.post(`/resources/${id}/reviews`, data),
};

export const notificationsAPI = {
  getAll: (params?: any) => api.get("/notifications", { params }),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put("/notifications/read-all"),
  delete: (id: string) => api.delete(`/notifications/${id}`),
  deleteAll: () => api.delete("/notifications"),
  getUnreadCount: () => api.get("/notifications/unread-count"),
};

export const messagesAPI = {
  getConversations: () => api.get("/messages/conversations"),
  createConversation: (data: any) => api.post("/messages/conversations", data),
  getMessages: (conversationId: string, params?: any) => api.get(`/messages/conversations/${conversationId}/messages`, { params }),
  sendMessage: (conversationId: string, data: any) => api.post(`/messages/conversations/${conversationId}/messages`, data),
  markRead: (conversationId: string) => api.put(`/messages/conversations/${conversationId}/read`),
  deleteMessage: (messageId: string) => api.delete(`/messages/messages/${messageId}`),
  searchUsers: (search: string) => api.get("/messages/search-users", { params: { search } }),
};

export const postsAPI = {
  getFeed: (params?: any) => api.get("/posts/feed", { params }),
  getAll: (params?: any) => api.get("/posts", { params }),
  getById: (id: string) => api.get(`/posts/${id}`),
  create: (data: any) => api.post("/posts", data),
  update: (id: string, data: any) => api.put(`/posts/${id}`, data),
  delete: (id: string) => api.delete(`/posts/${id}`),
  like: (id: string) => api.post(`/posts/${id}/like`),
  addComment: (id: string, data: any) => api.post(`/posts/${id}/comments`, data),
};

export const analyticsAPI = {
  getDashboard: () => api.get("/analytics/dashboard"),
  getPlatform: () => api.get("/analytics/platform"),
  getLeaderboard: (params?: any) => api.get("/analytics/leaderboard", { params }),
};

export default api;
