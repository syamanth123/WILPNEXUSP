import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Upload, X, Send, EyeOff } from 'lucide-react';
import { subjects, categories } from '@/data/mockData';
import { useToast } from '@/hooks/use-toast';

interface AskDoubtProps {
  onNavigate: (page: string) => void;
}

const AskDoubt = ({ onNavigate }: AskDoubtProps) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const { toast } = useToast();

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const validFiles = files.filter(file => {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      const isValidSize = file.size <= 10 * 1024 * 1024; // 10MB limit
      
      if (!isImage && !isVideo) {
        toast({
          title: "Invalid file type",
          description: "Please upload only images or videos.",
          variant: "destructive",
        });
        return false;
      }
      
      if (!isValidSize) {
        toast({
          title: "File too large",
          description: "Please upload files smaller than 10MB.",
          variant: "destructive",
        });
        return false;
      }
      
      return true;
    });
    
    setAttachments(prev => [...prev, ...validFiles]);
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim() || !description.trim() || !subject || !category) {
      toast({
        title: "Missing information",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    // Simulate successful submission
    toast({
      title: "Doubt submitted successfully!",
      description: "Your doubt has been posted and will be visible to teachers and peers.",
    });

    // Reset form
    setTitle('');
    setDescription('');
    setSubject('');
    setTopic('');
    setCategory('');
    setAttachments([]);
    setIsAnonymous(false);

    // Navigate back to home
    setTimeout(() => onNavigate('home'), 1500);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground mb-2">Ask a Doubt</h1>
          <p className="text-muted-foreground">
            Get help from teachers, peers, and AI assistants
          </p>
        </div>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">Describe Your Doubt</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Title */}
              <div className="space-y-2">
                <Label htmlFor="title" className="text-foreground">
                  Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  placeholder="e.g., Understanding Quadratic Equations"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-background border-border"
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label htmlFor="description" className="text-foreground">
                  Description <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="description"
                  placeholder="Provide detailed information about your doubt. The more specific you are, the better answers you'll receive."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-[120px] bg-background border-border"
                />
                <p className="text-xs text-muted-foreground">
                  {description.length}/500 characters
                </p>
              </div>

              {/* Subject and Topic */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-foreground">
                    Subject <span className="text-destructive">*</span>
                  </Label>
                  <Select value={subject} onValueChange={setSubject}>
                    <SelectTrigger className="bg-background border-border">
                      <SelectValue placeholder="Select subject" />
                    </SelectTrigger>
                    <SelectContent>
                      {subjects.filter(s => s !== 'All Subjects').map((subject) => (
                        <SelectItem key={subject} value={subject}>
                          {subject}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="topic" className="text-foreground">Topic</Label>
                  <Input
                    id="topic"
                    placeholder="e.g., Algebra, Calculus"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="bg-background border-border"
                  />
                </div>
              </div>

              {/* Category */}
              <div className="space-y-2">
                <Label className="text-foreground">
                  Category <span className="text-destructive">*</span>
                </Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="bg-background border-border">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex flex-wrap gap-2 mt-2">
                  <Badge variant="outline" className="text-xs">
                    💡 Concept: Understanding theoretical concepts
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    📝 Assignment: Help with homework or projects
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    📚 Exam: Preparation and practice questions
                  </Badge>
                </div>
              </div>

              {/* Post Anonymously Toggle */}
              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 bg-accent/50 rounded-lg border border-border">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                      <EyeOff className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <div>
                      <Label htmlFor="anonymous-toggle" className="text-foreground font-medium cursor-pointer">
                        Post Anonymously
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Your name and profile will be hidden from other users
                      </p>
                    </div>
                  </div>
                  <Switch
                    id="anonymous-toggle"
                    checked={isAnonymous}
                    onCheckedChange={setIsAnonymous}
                  />
                </div>
                {isAnonymous && (
                  <div className="flex items-center space-x-2 p-3 bg-primary/5 rounded-lg border border-primary/20">
                    <Badge variant="secondary" className="bg-muted text-muted-foreground">
                      WP
                    </Badge>
                    <span className="text-sm text-muted-foreground">
                      Your doubt will appear as posted by <span className="font-medium text-foreground">"Working Professional"</span>
                    </span>
                  </div>
                )}
              </div>

              {/* File Upload */}
              <div className="space-y-2">
                <Label className="text-foreground">Attachments (Optional)</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground mb-2">
                    Upload images or videos to help explain your doubt
                  </p>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="file-upload"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => document.getElementById('file-upload')?.click()}
                  >
                    Choose Files
                  </Button>
                  <p className="text-xs text-muted-foreground mt-2">
                    Max file size: 10MB • Supported: JPG, PNG, GIF, MP4, MOV
                  </p>
                </div>

                {/* Attachment Preview */}
                {attachments.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-foreground">Uploaded Files:</Label>
                    <div className="space-y-2">
                      {attachments.map((file, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-accent p-3 rounded-lg"
                        >
                          <div className="flex items-center space-x-2">
                            <div className="w-8 h-8 bg-primary rounded flex items-center justify-center">
                              <span className="text-primary-foreground text-xs">
                                {file.type.startsWith('image/') ? '🖼️' : '🎥'}
                              </span>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                {file.name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {(file.size / 1024 / 1024).toFixed(2)} MB
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeAttachment(index)}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <div className="flex items-center justify-between pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onNavigate('home')}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-primary hover:bg-primary-hover"
                >
                  <Send className="w-4 h-4 mr-2" />
                  Submit Doubt
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AskDoubt;