import { OctagonX } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';

/** Fallback for unexpected render errors. Keeps the user's data untouched and offers a reload. */
export function RouteErrorPage() {
  const error = useRouteError();
  console.error(error);

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unknown error';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-4 text-center">
        <OctagonX aria-hidden className="mx-auto size-8 text-destructive" />
        <h1 className="text-title">Something went wrong</h1>
        <p className="text-muted-foreground">
          The app hit an unexpected problem. Your files and archives have not been changed.
        </p>
        <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 text-left font-mono text-caption text-muted-foreground">
          {message}
        </pre>
        <Button onClick={() => window.location.assign('/')}>Reload app</Button>
      </div>
    </div>
  );
}
