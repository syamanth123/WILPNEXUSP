/**
 * Hook to initialize and load mock handout data for testing
 * Simulates file uploads for demonstration purposes
 */

import { useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { MOCK_MATHEMATICS_HANDOUT, MOCK_PPT_CONTENT } from '@/data/mockHandouts';

export const useMockDataLoader = () => {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);

  /**
   * Create a File object from text content
   */
  const createFileFromContent = (content: string, filename: string, mimeType: string = 'text/plain'): File => {
    const blob = new Blob([content], { type: mimeType });
    return new File([blob], filename, { type: mimeType });
  };

  /**
   * Upload mock handout file
   */
  const uploadMockHandout = useCallback(async () => {
    setIsLoading(true);
    try {
      const handoutFile = createFileFromContent(
        MOCK_MATHEMATICS_HANDOUT,
        'Mathematics_101_Complete_Syllabus.md',
        'text/markdown'
      );

      const formData = new FormData();
      formData.append('file', handoutFile);
      formData.append('title', 'Mathematics 101 - Complete Course Handout');
      formData.append('file_type', 'handout');
      formData.append('workspace', 'mathematics');
      formData.append('uploaded_by', 'Faculty');

      // Use direct upload via fetch instead of hook
      const response = await fetch('/api/knowledge-base', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
        },
        body: formData,
      });

      if (!response.ok) throw new Error('Upload failed');

      toast({
        title: 'Success',
        description: 'Mock mathematics handout loaded successfully!',
      });

      return true;
    } catch (error) {
      console.error('Mock handout upload error:', error);
      toast({
        title: 'Error',
        description: 'Failed to load mock handout. Please try again.',
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  /**
   * Upload mock PPT files
   */
  const uploadMockPPTs = useCallback(async () => {
    setIsLoading(true);
    let successCount = 0;

    try {
      const pptFiles = [
        {
          content: MOCK_PPT_CONTENT.ppt1_chapters,
          filename: 'Module_1_Vectors_and_Vector_Spaces.md',
          title: 'Linear Algebra Fundamentals - Module 1',
        },
        {
          content: MOCK_PPT_CONTENT.ppt2_chapters,
          filename: 'Module_3_Differential_Calculus.md',
          title: 'Differential Calculus - Module 3',
        },
        {
          content: MOCK_PPT_CONTENT.ppt3_chapters,
          filename: 'Module_4_Integral_Calculus.md',
          title: 'Integration Techniques - Module 4',
        },
      ];

      for (const pptData of pptFiles) {
        try {
          const pptFile = createFileFromContent(
            pptData.content,
            pptData.filename,
            'text/markdown'
          );

          const formData = new FormData();
          formData.append('file', pptFile);
          formData.append('title', pptData.title);
          formData.append('file_type', 'ppt');
          formData.append('workspace', 'mathematics');
          formData.append('uploaded_by', 'Faculty');

          const response = await fetch('/api/knowledge-base', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('authToken') || ''}`,
            },
            body: formData,
          });

          if (response.ok) {
            successCount++;
          }
        } catch (err) {
          console.error(`Failed to upload ${pptData.filename}:`, err);
        }
      }

      if (successCount > 0) {
        toast({
          title: 'Success',
          description: `Loaded ${successCount} mock PPT slides successfully!`,
        });
        setLoadedCount(prev => prev + successCount);
        return true;
      } else {
        throw new Error('No PPTs uploaded');
      }
    } catch (error) {
      console.error('Mock PPT upload error:', error);
      toast({
        title: 'Error',
        description: 'Failed to load mock PPT files. Please try again.',
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  /**
   * Load all mock data at once
   */
  const loadAllMockData = useCallback(async () => {
    setIsLoading(true);
    setLoadedCount(0);

    try {
      const handoutResult = await uploadMockHandout();
      if (handoutResult) {
        setLoadedCount(prev => prev + 1);
        // Small delay between uploads
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      const pptResult = await uploadMockPPTs();
      if (pptResult) {
        // Already updated in uploadMockPPTs
      }

      toast({
        title: 'Complete!',
        description: 'All mock data loaded. Refreshing knowledge base...',
      });

      return true;
    } catch (error) {
      console.error('Mock data loading error:', error);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [uploadMockHandout, uploadMockPPTs, toast]);

  return {
    isLoading,
    loadedCount,
    uploadMockHandout,
    uploadMockPPTs,
    loadAllMockData,
  };
};

export default useMockDataLoader;
