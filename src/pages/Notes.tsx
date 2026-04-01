import { useState } from 'react';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BookOpen, FileText, Plus, Search, Download, Share, Star, Clock, Tag } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface NotesProps {
  onNavigate: (page: string) => void;
}

interface Note {
  id: string;
  title: string;
  content: string;
  subject: string;
  tags: string[];
  createdAt: string;
  lastModified: string;
  isFavorite: boolean;
}

interface Resource {
  id: string;
  title: string;
  description: string;
  type: 'pdf' | 'video' | 'link' | 'document';
  subject: string;
  url: string;
  uploadedAt: string;
  size?: string;
}

const Notes = ({ onNavigate }: NotesProps) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [newNote, setNewNote] = useState({ title: '', content: '', subject: '', tags: '' });
  const { toast } = useToast();

  const [notes] = useState<Note[]>([
    {
      id: '1',
      title: 'Communication Theory Fundamentals',
      content: 'Communication theory studies how information is transmitted, received, and interpreted across channels...',
      subject: 'Communications',
      tags: ['communication', 'theory', 'fundamentals'],
      createdAt: '2024-01-15',
      lastModified: '2024-01-16',
      isFavorite: true
    },
    {
      id: '2',
      title: 'Technical Writing Essentials',
      content: 'Technical writing involves clear and concise documentation of complex processes and systems...',
      subject: 'Communications',
      tags: ['writing', 'technical', 'documentation'],
      createdAt: '2024-01-14',
      lastModified: '2024-01-14',
      isFavorite: false
    },
    {
      id: '3',
      title: 'Calculus Integration Techniques',
      content: 'Integration by parts, substitution, partial fractions...',
      subject: 'Mathematics',
      tags: ['calculus', 'integration', 'techniques'],
      createdAt: '2024-01-13',
      lastModified: '2024-01-15',
      isFavorite: true
    }
  ]);

  const [resources] = useState<Resource[]>([
    {
      id: '1',
      title: 'Public Speaking Guide',
      description: 'Comprehensive guide to effective presentations and public speaking',
      type: 'pdf',
      subject: 'Communications',
      url: '#',
      uploadedAt: '2024-01-15',
      size: '15.2 MB'
    },
    {
      id: '2',
      title: 'Linear Algebra Video Lectures',
      description: 'MIT OpenCourseWare linear algebra complete course',
      type: 'video',
      subject: 'Mathematics',
      url: '#',
      uploadedAt: '2024-01-14'
    },
    {
      id: '3',
      title: 'Media Analysis Tools',
      description: 'Interactive tools for analyzing media and communication patterns',
      type: 'link',
      subject: 'Communications',
      url: '#',
      uploadedAt: '2024-01-13'
    }
  ]);

  const subjects = ['All', 'Mathematics', 'Communications'];

  const filteredNotes = notes.filter(note => {
    const matchesSearch = note.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         note.content.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSubject = selectedSubject === 'All' || note.subject === selectedSubject;
    return matchesSearch && matchesSubject;
  });

  const filteredResources = resources.filter(resource => {
    const matchesSearch = resource.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         resource.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSubject = selectedSubject === 'All' || resource.subject === selectedSubject;
    return matchesSearch && matchesSubject;
  });

  const handleCreateNote = () => {
    if (!newNote.title || !newNote.content) {
      toast({
        title: "Please fill required fields",
        description: "Title and content are required to create a note.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Note created!",
      description: "Your note has been saved successfully.",
    });

    setNewNote({ title: '', content: '', subject: '', tags: '' });
  };

  const getResourceIcon = (type: string) => {
    switch (type) {
      case 'pdf':
        return <FileText className="w-5 h-5 text-red-500" />;
      case 'video':
        return <BookOpen className="w-5 h-5 text-blue-500" />;
      case 'link':
        return <Share className="w-5 h-5 text-green-500" />;
      default:
        return <FileText className="w-5 h-5 text-gray-500" />;
    }
  };

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-secondary/10">
      <div className="max-w-6xl mx-auto p-6">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-gradient-to-br from-primary to-secondary rounded-xl flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">Notes & Resources</h1>
                <p className="text-muted-foreground">Organize your study materials and resources</p>
              </div>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Note
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create New Note</DialogTitle>
                  <DialogDescription>
                    Add a note with subject and tags so you can find it later.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Title</label>
                    <Input
                      value={newNote.title}
                      onChange={(e) => setNewNote({ ...newNote, title: e.target.value })}
                      placeholder="Enter note title..."
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-2 block">Subject</label>
                    <Select value={newNote.subject} onValueChange={(value) => setNewNote({ ...newNote, subject: value })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select subject" />
                      </SelectTrigger>
                      <SelectContent>
                        {subjects.filter(s => s !== 'All').map((subject) => (
                          <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-2 block">Content</label>
                    <Textarea
                      value={newNote.content}
                      onChange={(e) => setNewNote({ ...newNote, content: e.target.value })}
                      placeholder="Write your note content..."
                      className="min-h-[200px]"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-2 block">Tags (comma separated)</label>
                    <Input
                      value={newNote.tags}
                      onChange={(e) => setNewNote({ ...newNote, tags: e.target.value })}
                      placeholder="e.g., calculus, integration, techniques"
                    />
                  </div>
                  <div className="flex justify-end space-x-2">
                    <Button variant="outline">Cancel</Button>
                    <Button onClick={handleCreateNote}>Create Note</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {/* Search and Filters */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search notes and resources..."
                className="pl-10"
              />
            </div>
            <Select value={selectedSubject} onValueChange={setSelectedSubject}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((subject) => (
                  <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Content Tabs */}
        <Tabs defaultValue="notes" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="notes" className="flex items-center space-x-2">
              <FileText className="w-4 h-4" />
              <span>My Notes ({filteredNotes.length})</span>
            </TabsTrigger>
            <TabsTrigger value="resources" className="flex items-center space-x-2">
              <BookOpen className="w-4 h-4" />
              <span>Resources ({filteredResources.length})</span>
            </TabsTrigger>
          </TabsList>

          {/* Notes Tab */}
          <TabsContent value="notes" className="mt-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredNotes.map((note) => (
                <Card key={note.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-lg line-clamp-2">{note.title}</CardTitle>
                        <Badge variant="secondary" className="mt-2">{note.subject}</Badge>
                      </div>
                      {note.isFavorite && (
                        <Star className="w-4 h-4 text-yellow-500 fill-current" />
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-3">
                      {note.content}
                    </p>
                    
                    <div className="flex flex-wrap gap-1 mb-3">
                      {note.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-xs">
                          <Tag className="w-3 h-3 mr-1" />
                          {tag}
                        </Badge>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-3">
                      <div className="flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>Modified {note.lastModified}</span>
                      </div>
                    </div>

                    <div className="flex space-x-2">
                      <Button size="sm" variant="outline" className="flex-1">
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost">
                        <Share className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Resources Tab */}
          <TabsContent value="resources" className="mt-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredResources.map((resource) => (
                <Card key={resource.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start space-x-3">
                      {getResourceIcon(resource.type)}
                      <div className="flex-1">
                        <CardTitle className="text-lg line-clamp-2">{resource.title}</CardTitle>
                        <Badge variant="secondary" className="mt-2">{resource.subject}</Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {resource.description}
                    </p>

                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-4">
                      <span>Uploaded {resource.uploadedAt}</span>
                      {resource.size && <span>{resource.size}</span>}
                    </div>

                    <div className="flex space-x-2">
                      <Button size="sm" className="flex-1">
                        <Download className="w-4 h-4 mr-2" />
                        Access
                      </Button>
                      <Button size="sm" variant="ghost">
                        <Share className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        {(filteredNotes.length === 0 && filteredResources.length === 0) && (
          <div className="text-center py-12">
            <BookOpen className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground mb-4">No notes or resources found matching your criteria.</p>
            <Button variant="outline" onClick={() => { setSearchTerm(''); setSelectedSubject('All'); }}>
              Clear Filters
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default Notes;