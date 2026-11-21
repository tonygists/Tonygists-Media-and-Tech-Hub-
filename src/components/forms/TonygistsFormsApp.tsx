import React, { useState, useEffect } from 'react';
import { FormsDashboardView } from './FormsDashboardView';
import { FormBuilderView } from './FormBuilderView';
import { PublicFormView } from './PublicFormView';
import { LandingPageView } from './LandingPageView';
import { SuperAdminDashboardView } from './SuperAdminDashboardView';
import { AuthModal } from './AuthModal';
import { AiFormGeneratorModal } from './AiFormGeneratorModal';
import { AboutFormsView } from './AboutFormsView';
import { FaqFormsView } from './FaqFormsView';
import { getCurrentUser, setCurrentUser as setCurrentUserInDb, isSuperAdmin, saveForm } from '../../lib/formsDb';
import { logoutUser } from '../../lib/firebase';
import { UserProfile, FormTemplate, TonygistsForm } from '../../types';

export const TonygistsFormsApp: React.FC = () => {
  const [currentPath, setCurrentPath] = useState<string>(window.location.pathname);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(getCurrentUser());
  
  // Modals state
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [selectedTemplateTitle, setSelectedTemplateTitle] = useState<string | undefined>();
  const [pendingTemplate, setPendingTemplate] = useState<FormTemplate | null>(null);

  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
      setCurrentUser(getCurrentUser());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (url: string) => {
    window.history.pushState({}, '', url);
    setCurrentPath(url);
    setCurrentUser(getCurrentUser());
    window.scrollTo(0, 0);
  };

  const path = currentPath.toLowerCase();

  // Template handle
  const handleSelectTemplate = (template: FormTemplate) => {
    const user = getCurrentUser();
    if (!user) {
      setPendingTemplate(template);
      setSelectedTemplateTitle(template.title);
      setAuthInitialMode('login');
      setIsAuthOpen(true);
      return;
    }

    createFormFromTemplate(template);
  };

  const createFormFromTemplate = async (template: FormTemplate) => {
    const newId = 'form_' + Date.now();
    const createdForm: TonygistsForm = {
      id: newId,
      title: template.title,
      description: template.description,
      category: template.category,
      isAcceptingResponses: true,
      collectEmail: true,
      confirmationMessage: template.confirmationMessage || 'Thank you! Your response has been recorded.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      responseCount: 0,
      isPublished: true,
      theme: template.theme || { headerColor: '#673ab7', backgroundColor: '#f8fafc' },
      questions: template.questions.map((q, idx) => ({
        ...q,
        id: `q_${idx}_${Math.random().toString(36).substring(2, 6)}`
      }))
    };

    await saveForm(createdForm);
    navigate(`/forms/builder/${newId}`);
  };

  const handleAuthSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    if (pendingTemplate) {
      createFormFromTemplate(pendingTemplate);
      setPendingTemplate(null);
    } else {
      navigate('/forms/dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch (err) {
      console.warn('Logout error:', err);
    }
    setCurrentUserInDb(null);
    setCurrentUser(null);
    navigate('/forms');
  };

  const handleAiFormGenerated = async (generatedForm: TonygistsForm) => {
    await saveForm(generatedForm);
    navigate(`/forms/builder/${generatedForm.id}`);
  };

  // Route 0: About & FAQ Pages
  if (path === '/about' || path === '/forms/about' || path === '/about-us') {
    return <AboutFormsView onNavigateHome={() => navigate('/forms')} />;
  }

  if (path === '/faq' || path === '/forms/faq' || path === '/frequently-asked-questions') {
    return <FaqFormsView />;
  }

  // Route 1: Super Admin Dashboard -> /forms/admin or /forms/super-admin
  if (path.startsWith('/forms/admin') || path.startsWith('/forms/super-admin')) {
    return (
      <SuperAdminDashboardView
        currentUserEmail={currentUser?.email || 'tonygiststv@gmail.com'}
        onNavigateHome={() => navigate('/forms')}
      />
    );
  }

  // Route 2: Public Published Form View -> /forms/form/{formId} or /forms/d/{formId}
  if (path.startsWith('/forms/form/') || path.startsWith('/forms/d/')) {
    const segments = currentPath.split('/');
    const formId = segments[3] || 'sample-admission';

    return (
      <PublicFormView
        formId={formId}
        onNavigateDashboard={() => navigate('/forms')}
      />
    );
  }

  // Route 3: Form Builder Questions View -> /forms/builder/{formId} or /forms/edit/{formId}
  if (path.startsWith('/forms/builder/') || path.startsWith('/forms/edit/')) {
    const segments = currentPath.split('/');
    const formId = segments[3] || 'sample-admission';

    return (
      <FormBuilderView
        formId={formId}
        initialTab="questions"
        onNavigateDashboard={() => navigate('/forms/dashboard')}
        onNavigatePreview={(id) => navigate(`/forms/form/${id}`)}
      />
    );
  }

  // Route 4: Form Builder Responses View -> /forms/responses/{formId}
  if (path.startsWith('/forms/responses/')) {
    const segments = currentPath.split('/');
    const formId = segments[3] || 'sample-admission';

    return (
      <FormBuilderView
        formId={formId}
        initialTab="responses"
        onNavigateDashboard={() => navigate('/forms/dashboard')}
        onNavigatePreview={(id) => navigate(`/forms/form/${id}`)}
      />
    );
  }

  // Route 5: Authenticated User Dashboard -> /forms/dashboard
  if (path === '/forms/dashboard' || (path === '/forms' && currentUser)) {
    return (
      <>
        <FormsDashboardView
          onNavigateBuilder={(id) => navigate(`/forms/builder/${id}`)}
          onNavigatePreview={(id) => navigate(`/forms/form/${id}`)}
          onNavigateResponses={(id) => navigate(`/forms/responses/${id}`)}
          currentUser={currentUser}
          onLogout={handleLogout}
        />

        <AiFormGeneratorModal
          isOpen={isAiModalOpen}
          onClose={() => setIsAiModalOpen(false)}
          onFormGenerated={handleAiFormGenerated}
        />
      </>
    );
  }

  // Default Public Landing Page (No Login Required) -> /forms, /forms/landing
  return (
    <>
      <LandingPageView
        onSelectTemplate={handleSelectTemplate}
        onOpenAiGenerator={() => setIsAiModalOpen(true)}
        onOpenAuth={(mode = 'login') => {
          setAuthInitialMode(mode);
          setSelectedTemplateTitle(undefined);
          setIsAuthOpen(true);
        }}
        onNavigateDashboard={() => navigate('/forms/dashboard')}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={handleAuthSuccess}
        initialMode={authInitialMode}
        selectedTemplateTitle={selectedTemplateTitle}
      />

      <AiFormGeneratorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        onFormGenerated={handleAiFormGenerated}
      />
    </>
  );
};

export default TonygistsFormsApp;
