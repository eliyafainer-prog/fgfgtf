import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'אירעה שגיאה בלתי צפויה בטעינת הנתונים.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Tournament ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyText = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          if (String(parsed.error).includes('Quota exceeded')) {
            friendlyText =
              'חריגה ממכסת הקריאות היומית של Firestore. המכסה מתאפסת למחרת.';
          } else if (String(parsed.error).includes('Missing or insufficient permissions')) {
            friendlyText =
              'אין הרשאה לבצע פעולה זו. ודא שהתחברת עם חשבון המנהל המאושר.';
          } else {
            friendlyText = parsed.error;
          }
        }
      } catch {
        // Keep plain message
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-right">
            <h2 className="text-lg font-bold text-slate-900 mb-2">
              שגיאה בטעינת מערכת הטורניר
            </h2>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">
              {friendlyText}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              טען מחדש
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
