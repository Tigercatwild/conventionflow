import { useEffect } from "react";
import { Switch, Route } from "wouter";
import { queryClient, setQueryClientInstance } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import AuthPage from "@/pages/auth";
import Home from "@/pages/home";
import ConventionBuilder from "@/pages/convention-builder";
import AdminDashboard from "@/pages/admin-dashboard";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/convention/:id" component={ConventionBuilder} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  // Set query client instance for global error handling
  useEffect(() => {
    setQueryClientInstance(queryClient);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
