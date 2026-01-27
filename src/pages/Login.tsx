import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import teacherStudentIllustration from '@/assets/teacher-student-illustration.png';
import wilpLogo from '@/assets/wilp-logo.png';

interface LoginProps {
  onLogin: (role: 'student' | 'faculty') => void;
}

const Login = ({ onLogin }: LoginProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const handleLogin = () => {
    // Determine role based on email
    const isFaculty = email.toLowerCase().includes('faculty') || 
                      email.toLowerCase().includes('prof') ||
                      email.toLowerCase().includes('admin');
    onLogin(isFaculty ? 'faculty' : 'student');
  };

  const handleFacultyLogin = () => {
    onLogin('faculty');
  };

  const handleBitsEmailLogin = () => {
    // For prototype, treat BITS email login as student by default
    onLogin('student');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100 to-sky-50 relative overflow-hidden">
      {/* Decorative curved background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -bottom-1/2 -left-1/4 w-[150%] h-full bg-sky-100/50 rounded-[50%] transform rotate-3" />
        <div className="absolute -bottom-1/3 -right-1/4 w-[120%] h-full bg-sky-50/50 rounded-[50%] transform -rotate-3" />
      </div>

      {/* Header */}
      <header className="relative z-10 bg-white shadow-sm">
        {/* Multi-color top border */}
        <div className="flex h-1.5">
          <div className="flex-1 bg-yellow-400" />
          <div className="flex-1 bg-blue-500" />
          <div className="flex-1 bg-red-500" />
        </div>
        
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          {/* Left: BITS Pilani Logo */}
          <div className="flex items-center gap-3">
            <img 
              src={wilpLogo} 
              alt="BITS Pilani" 
              className="h-14 w-14 object-contain"
            />
            <div className="hidden sm:block">
              <div className="text-sm font-bold text-gray-800 leading-tight">WORK</div>
              <div className="text-sm font-bold text-gray-800 leading-tight">INTEGRATED</div>
              <div className="text-sm font-bold text-gray-800 leading-tight">LEARNING</div>
              <div className="text-sm font-bold text-gray-800 leading-tight">PROGRAMMES</div>
            </div>
          </div>

          {/* Right: Innovate Achieve Lead graphic */}
          <div className="flex gap-0.5">
            <div className="bg-yellow-400 px-3 py-2 text-white text-xs font-semibold rounded-l">
              innovate
            </div>
            <div className="bg-blue-500 px-3 py-2 text-white text-xs font-semibold">
              achieve
            </div>
            <div className="bg-orange-500 px-3 py-2 text-white text-xs font-semibold rounded-r flex items-center gap-1">
              lead
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2z" />
              </svg>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex items-center justify-center min-h-[calc(100vh-80px)] px-4 py-8">
        <Card className="w-full max-w-4xl bg-white shadow-xl rounded-2xl overflow-hidden">
          <div className="flex flex-col lg:flex-row">
            {/* Left Column: Illustration */}
            <div className="lg:w-1/2 bg-gradient-to-br from-sky-50 to-blue-50 p-8 flex items-center justify-center">
              <img 
                src={teacherStudentIllustration} 
                alt="Teacher and Student" 
                className="max-w-full h-auto max-h-80 lg:max-h-96 object-contain"
              />
            </div>

            {/* Right Column: Login Form */}
            <div className="lg:w-1/2 p-8 lg:p-12">
              {/* Title */}
              <div className="text-center mb-8">
                <h1 className="text-3xl font-bold">
                  <span className="text-blue-600">WILP</span>
                  <span className="text-gray-600"> NEXUS</span>
                </h1>
                <p className="text-gray-500 mt-2">Sign in to continue</p>
              </div>

              {/* Form */}
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    BITS Email Address
                  </label>
                  <Input
                    type="email"
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Password
                  </label>
                  <Input
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Checkbox 
                      id="remember" 
                      checked={rememberMe}
                      onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                    />
                    <label htmlFor="remember" className="text-sm text-gray-600 cursor-pointer">
                      Remember Me
                    </label>
                  </div>
                  <button className="text-sm text-blue-600 hover:underline">
                    Forgot password?
                  </button>
                </div>

                <Button 
                  onClick={handleLogin}
                  className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  Log In
                </Button>

                <Button 
                  onClick={handleBitsEmailLogin}
                  className="w-full h-11 bg-blue-500 hover:bg-blue-600 text-white font-medium"
                >
                  Login with BITS Email
                </Button>

                {/* Faculty/Admin Link */}
                <div className="text-center pt-2">
                  <button 
                    onClick={handleFacultyLogin}
                    className="text-sm text-blue-600 hover:underline font-medium"
                  >
                    Login as Faculty / Admin
                  </button>
                </div>

                {/* Support Link */}
                <div className="text-center text-sm text-gray-500 pt-4">
                  Having trouble?{' '}
                  <button className="text-blue-600 hover:underline">
                    Contact Support
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </main>

      {/* Dev Mode Notice */}
      <div className="fixed bottom-4 right-4 z-50 bg-amber-100 border border-amber-300 rounded-lg px-4 py-2 text-sm text-amber-800">
        <span className="font-semibold">Dev Mode:</span> Use 'faculty' in email for Faculty Dashboard
      </div>
    </div>
  );
};

export default Login;
