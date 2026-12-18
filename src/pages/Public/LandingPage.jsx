import { Link } from 'react-router-dom';

const LandingPage = () => {
  return (
    <main className="min-h-screen bg-[#faf2f1] flex flex-col items-center justify-center px-4 selection:bg-[#9e4760] selection:text-white">
      <div className="max-w-3xl text-center space-y-6">
        <h1 className="font-display text-5xl font-normal text-[#22171a] tracking-tight">
          Rescue<span className="text-[#22171a]">Pulse</span>
        </h1>
        <p className="text-lg text-[#5e5053] leading-relaxed">
          SOS alerts for injured street animals. Coordinate volunteers, admins,
          and supporters in one place.
        </p>
        <div className="flex gap-3 justify-center pt-2">
          <Link
            to="/register"
            className="px-6 py-2.5 bg-[#9e4760] hover:bg-[#85384f] text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Get Started
          </Link>
          <Link
            to="/login"
            className="px-6 py-2.5 border border-[#22171a] text-[#22171a] hover:bg-[#22171a]/8 font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Log In
          </Link>
        </div>
      </div>
    </main>
  );
};

export default LandingPage;

