import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  timeout: 15000,
});

// Send the login token with every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("sq_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// An expired session on a staff or admin page sends the user to the login page
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || "";
    if (err.response?.status === 401 && !url.includes("/auth/login") && localStorage.getItem("sq_token")) {
      localStorage.removeItem("sq_token");
      if (/^\/(staff|admin)/.test(window.location.pathname)) window.location.assign("/login");
    }
    return Promise.reject(err);
  }
);

// A readable message for any failed request
export const getErrorMessage = (err) => {
  if (err.response?.data?.message) return err.response.data.message;
  if (err.code === "ECONNABORTED") return "The server took too long to respond. Please try again.";
  if (err.request) return "Cannot reach the server. Check your internet connection and try again.";
  return err.message;
};

export default api;