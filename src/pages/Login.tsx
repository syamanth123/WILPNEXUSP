import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import bitsLogo from '@/assets/bits-logo.jpeg';
import illustration from '@/assets/illustration.jpeg';
import tagline from '@/assets/tagline.jpeg';

interface LoginProps {
  onLogin: (role: 'student' | 'faculty') => void;
}

const Login = ({ onLogin }: LoginProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const handleLogin = () => {
    const isFaculty = email.toLowerCase().includes('faculty') || 
                      email.toLowerCase().includes('prof') ||
                      email.toLowerCase().includes('admin');
    onLogin(isFaculty ? 'faculty' : 'student');
  };

  const handleFacultyLogin = () => {
    onLogin('faculty');
  };

  const handleBitsEmailLogin = () => {
    onLogin('student');
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-blue-50 to-white">
      {/* Header */}
      <header className="bg-white h-20 flex items-center justify-between px-6 lg:px-12 animate-fade-in">
        {/* Left: BITS Pilani Logo */}
        <img 
          src={bitsLogo} 
          alt="BITS Pilani - Work Integrated Learning Programmes" 
          className="h-16 object-contain transition-transform duration-300 hover:scale-105"
        />

        {/* Right: Tagline Graphic */}
        <img 
          src={tagline} 
          alt="Innovate Achieve Lead" 
          className="h-12 object-contain hidden sm:block transition-transform duration-300 hover:scale-105"
        />
      </header>

      {/* Color Strip */}
      <div className="flex h-1 overflow-hidden">
        <div className="flex-1 bg-yellow-400 animate-[slideInLeft_0.6s_ease-out]" style={{ animationDelay: '0.2s', animationFillMode: 'backwards' }} />
        <div className="flex-1 bg-sky-400 animate-[slideInLeft_0.6s_ease-out]" style={{ animationDelay: '0.3s', animationFillMode: 'backwards' }} />
        <div className="flex-1 bg-red-500 animate-[slideInLeft_0.6s_ease-out]" style={{ animationDelay: '0.4s', animationFillMode: 'backwards' }} />
      </div>

      {/* Main Content - Full width illustration with overlapping form card */}
      <main className="flex-1 relative">
        {/* Full-width Illustration Background */}
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
          <img 
            src={illustration} 
            alt="Teacher and Student" 
            className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-105"
          />
          {/* Subtle overlay for better form visibility */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-white/30" />
        </div>

        {/* Form Card - Positioned on the right */}
        <div className="relative z-10 min-h-[calc(100vh-84px)] flex items-center justify-end px-4 lg:px-16">
          <div 
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 lg:p-10 my-8 animate-[scaleIn_0.5s_ease-out] transition-all duration-300 hover:shadow-3xl"
            style={{ animationDelay: '0.3s', animationFillMode: 'backwards' }}
          >
            {/* Logo and Title */}
            <div className="text-center mb-8">
              <img 
                src="https://admissionmitra.in/admin/images/college/CLG_66efe494bd46a.png" 
                alt="WILP Nexus Logo" 
                className="w-20 h-20 mx-auto mb-4 rounded-full object-contain mix-blend-multiply"
              />
              <h1 className="text-4xl font-bold animate-fade-in" style={{ animationDelay: '0.5s', animationFillMode: 'backwards' }}>
                <span className="text-blue-600">WILP</span>
                <span className="text-gray-400"> NEXUS</span>
              </h1>
              <p className="text-gray-400 mt-2 animate-fade-in" style={{ animationDelay: '0.6s', animationFillMode: 'backwards' }}>
                Sign in to continue
              </p>
            </div>

            {/* Form */}
            <div className="space-y-4">
              <div className="animate-fade-in" style={{ animationDelay: '0.7s', animationFillMode: 'backwards' }}>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  BITS Email Address
                </label>
                <Input
                  type="email"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 border-gray-300 rounded-lg transition-all duration-200 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="animate-fade-in" style={{ animationDelay: '0.8s', animationFillMode: 'backwards' }}>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Password
                </label>
                <Input
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-10 border-gray-300 rounded-lg transition-all duration-200 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-between animate-fade-in" style={{ animationDelay: '0.9s', animationFillMode: 'backwards' }}>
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
                <button className="text-sm text-blue-600 hover:underline transition-colors duration-200 hover:text-blue-700">
                  Forgot password?
                </button>
              </div>

              <Button 
                onClick={handleLogin}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-all duration-200 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] animate-fade-in"
                style={{ animationDelay: '1s', animationFillMode: 'backwards' }}
              >
                Log In
              </Button>

              <Button 
                onClick={handleBitsEmailLogin}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-all duration-200 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] animate-fade-in"
                style={{ animationDelay: '1.1s', animationFillMode: 'backwards' }}
              >
                Login with BITS Email
              </Button>

              {/* Support Link */}
              <div className="text-center text-sm text-gray-500 pt-2 animate-fade-in" style={{ animationDelay: '1.2s', animationFillMode: 'backwards' }}>
                Having trouble?{' '}
                <button className="text-blue-600 hover:underline transition-colors duration-200 hover:text-blue-700">
                  Contact Support
                </button>
              </div>

              {/* Faculty/Admin Link */}
              <div className="text-center pt-2 animate-fade-in" style={{ animationDelay: '1.3s', animationFillMode: 'backwards' }}>
                <button 
                  onClick={handleFacultyLogin}
                  className="text-sm text-blue-600 hover:underline font-medium transition-all duration-200 hover:text-blue-700"
                >
                  Login as Faculty / Admin
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Login;
