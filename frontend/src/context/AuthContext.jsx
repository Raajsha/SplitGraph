
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Verify an existing session when the application loads.
  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem("splitgraph_token");

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get("/auth/me");

        const userId = response.data.userId;

        const storedUser = JSON.parse(
          localStorage.getItem("splitgraph_user") || "null"
        );

        const currentUser =
          storedUser?.id === userId
            ? storedUser
            : { id: userId };

        setUser(currentUser);
        localStorage.setItem(
          "splitgraph_user",
          JSON.stringify(currentUser)
        );
      } catch (error) {
        localStorage.removeItem("splitgraph_token");
        localStorage.removeItem("splitgraph_user");
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, []);

  // Login
  const login = async (credentials) => {
    const response = await api.post("/auth/login", credentials);

    const { user: userData, token } = response.data.data;

    localStorage.setItem("splitgraph_token", token);
    localStorage.setItem(
      "splitgraph_user",
      JSON.stringify(userData)
    );

    setUser(userData);

    return userData;
  };

  // Registration
  const register = async (userData) => {
    const response = await api.post("/auth/register", userData);

    const { user: newUser, token } = response.data.data;

    localStorage.setItem("splitgraph_token", token);
    localStorage.setItem(
      "splitgraph_user",
      JSON.stringify(newUser)
    );

    setUser(newUser);

    return newUser;
  };

  // Logout
  const logout = () => {
    localStorage.removeItem("splitgraph_token");
    localStorage.removeItem("splitgraph_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        isAuthenticated: Boolean(user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
