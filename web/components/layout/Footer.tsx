"use client";

import { T } from "@/components/locale-provider";
import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { GithubIcon } from "@/components/ui/brand-icons";
import { createClient } from "@/lib/supabase/client";

interface FooterProps {
  variant?: "full" | "simple";
}

export function Footer({ variant = "simple" }: FooterProps) {
  const currentYear = new Date().getFullYear();
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getUser().then(({ data }) => {
      setIsAuthenticated(!!data.user);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session?.user);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (variant === "full") {
    return (
      <footer className="border-t bg-background">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* Brand */}
            <div className="sm:col-span-2 lg:col-span-1">
              <div className="flex items-center gap-2">
                <Image src="/new_logo_1.png" alt="Jobnest Logo" width={32} height={32} className="h-8 w-8 logo-light" />
                <Image src="/dark_logo.png" alt="Jobnest Logo" width={32} height={32} className="h-8 w-8 logo-dark" />
                <span className="font-semibold">Jobnest</span>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                The simple, powerful way to organize your job search and land
                your dream job.
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                A{" "}
                <a
                  href="https://nishpatel.dev"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  Nish Patel
                </a>{" "}
                <T>Product</T>
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <h4 className="font-semibold text-sm"><T>Product</T></h4>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {isAuthenticated ? (
                  <>
                    <li>
                      <Link
                        href="/dashboard"
                        className="transition-colors hover:text-foreground"
                      >
                        <T>Dashboard</T>
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/applications"
                        className="transition-colors hover:text-foreground"
                      >
                        <T>Applications</T>
                      </Link>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <Link
                        href="/signup"
                        className="transition-colors hover:text-foreground"
                      >
                        <T>Get Started</T>
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/login"
                        className="transition-colors hover:text-foreground"
                      >
                        <T>Sign In</T>
                      </Link>
                    </li>
                  </>
                )}
                <li>
                  <Link
                    href="/contact"
                    className="transition-colors hover:text-foreground"
                  >
                    <T>Contact</T>
                  </Link>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h4 className="font-semibold text-sm"><T>Legal</T></h4>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link
                    href="/privacy"
                    className="transition-colors hover:text-foreground"
                  >
                    <T>Privacy Policy</T>
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terms"
                    className="transition-colors hover:text-foreground"
                  >
                    <T>Terms of Use</T>
                  </Link>
                </li>
                <li>
                  <Link
                    href="/cookies"
                    className="transition-colors hover:text-foreground"
                  >
                    <T>Cookie Policy</T>
                  </Link>
                </li>
              </ul>
            </div>

            {/* Company & Support */}
            <div>
              <h4 className="font-semibold text-sm"><T>Support</T></h4>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                <li>
                  <a
                    href="https://nishpatel.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-foreground"
                  >
                    Nish Patel
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/Git-Nish14/Jobnest"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-foreground inline-flex items-center gap-1"
                  >
                    <GithubIcon className="h-3 w-3" />
                    GitHub
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t pt-8 flex flex-col items-center justify-between gap-4 sm:flex-row">
            <p className="text-xs text-muted-foreground sm:text-sm">
              © {currentYear}{" "}
              <a
                href="https://nishpatel.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium hover:text-foreground transition-colors"
              >
                Nish Patel
              </a>
              . All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <a
                href="https://github.com/Git-Nish14/Jobnest"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground transition-colors"
                aria-label="GitHub"
              >
                <GithubIcon className="h-5 w-5" />
              </a>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  // Simple footer for internal pages
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <Image src="/new_logo_1.png" alt="Jobnest Logo" width={24} height={24} className="h-6 w-6 logo-light" />
            <Image src="/dark_logo.png" alt="Jobnest Logo" width={24} height={24} className="h-6 w-6 logo-dark" />
            <span className="text-sm font-medium">Jobnest</span>
            <span className="text-xs text-muted-foreground">
              — A{" "}
              <a
                href="https://nishpatel.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                Nish Patel
              </a>{" "}
              <T>Product</T>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
            <Link
              href="/contact"
              className="transition-colors hover:text-foreground"
            >
              <T>Contact</T>
            </Link>
            <Link
              href="/privacy"
              className="transition-colors hover:text-foreground"
            >
              <T>Privacy</T>
            </Link>
            <Link
              href="/terms"
              className="transition-colors hover:text-foreground"
            >
              <T>Terms</T>
            </Link>
            <Link
              href="/cookies"
              className="transition-colors hover:text-foreground"
            >
              Cookies
            </Link>
            <Link
              href="/privacy#do-not-sell"
              className="transition-colors hover:text-foreground"
            >
              <T>Do Not Sell My Info</T>
            </Link>
            <a
              href="https://github.com/Git-Nish14/Jobnest"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground inline-flex items-center gap-1"
            >
              <GithubIcon className="h-3 w-3" />
              GitHub
            </a>
          </div>
        </div>
        <div className="mt-4 text-center text-xs text-muted-foreground sm:text-left">
          © {currentYear}{" "}
          <a
            href="https://nishpatel.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium hover:text-foreground transition-colors"
          >
            Nish Patel
          </a>
          . All rights reserved.
        </div>
      </div>
    </footer>
  );
}
