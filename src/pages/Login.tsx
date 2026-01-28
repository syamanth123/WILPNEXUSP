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
      <header className="bg-white h-20 flex items-center justify-between px-6 lg:px-12">
        {/* Left: BITS Pilani Logo */}
        <img 
          src={bitsLogo} 
          alt="BITS Pilani - Work Integrated Learning Programmes" 
          className="h-16 object-contain"
        />

        {/* Right: Tagline Graphic */}
        <img 
          src={tagline} 
          alt="Innovate Achieve Lead" 
          className="h-12 object-contain hidden sm:block"
        />
      </header>

      {/* Color Strip */}
      <div className="flex h-1">
        <div className="flex-1 bg-yellow-400" />
        <div className="flex-1 bg-sky-400" />
        <div className="flex-1 bg-red-500" />
      </div>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-5xl bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-5">
            {/* Left Column: Illustration (60%) */}
            <div className="lg:col-span-3 bg-gradient-to-br from-sky-50 to-blue-100 p-4 flex items-center justify-center min-h-[300px] lg:min-h-[500px]">
              <img 
                src={illustration} 
                alt="Teacher and Student" 
                className="w-full h-full object-contain max-h-[450px]"
              />
            </div>

            {/* Right Column: Login Form (40%) */}
            <div className="lg:col-span-2 p-8 lg:p-12 flex flex-col justify-center">
              {/* Title */}
              <div className="text-center mb-8">
                <h1 className="text-3xl font-bold">
                  <span className="text-blue-600">WILP</span>
                  <span className="text-gray-500"> NEXUS</span>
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
                    className="w-full h-11 border-gray-300 rounded-lg"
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
                    className="w-full h-11 border-gray-300 rounded-lg"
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
                  className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg"
                >
                  Log In
                </Button>

                <Button 
                  onClick={handleBitsEmailLogin}
                  className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg"
                >
                  Login with BITS Email
                </Button>

                {/* Support Link */}
                <div className="text-center text-sm text-gray-500 pt-2">
                  Having trouble?{' '}
                  <button className="text-blue-600 hover:underline">
                    Contact Support
                  </button>
                </div>

                {/* Faculty/Admin Link */}
                <div className="text-center pt-2">
                  <button 
                    onClick={handleFacultyLogin}
                    className="text-sm text-blue-600 hover:underline font-medium"
                  >
                    Login as Faculty / Admin
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Login;
