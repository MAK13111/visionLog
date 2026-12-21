import { useState } from 'react';
import Brand from './Brand';
import { CameraSafeguards, Gallery, GettingStarted, LandingFooter, UseCases } from './LandingContent';
import './LandingPage.css';

const media = (process.env.PUBLIC_URL || '') + '/demo/';

function DemoVideo() {
  const [unavailable, setUnavailable] = useState(false);

  return (
    <figure className="demo-player">
      <div className="demo-player-bar">
        <strong>CCTV analytics examples</strong>
        <span className="demo-label">Illustrative demo</span>
      </div>
      {unavailable ? (
        <img className="demo-fallback" src={media + 'entry-gate.jpg'} alt="Illustrative people detection at an entry gate" />
      ) : (
        <video
          src={media + 'detection-demo.mp4'}
          poster={media + 'entry-gate.jpg'}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-label="Simulated CCTV detection video"
          onError={() => setUnavailable(true)}
        />
      )}
      <figcaption className="demo-player-bar demo-player-footer">
        <span>People, vehicles, and PPE detection</span>
        <a href="#solutions">View gallery <span aria-hidden="true">→</span></a>
      </figcaption>
    </figure>
  );
}

export default function LandingPage({ themeControl, signedIn = false }) {
  const actionHref = signedIn ? '#new-project' : '#sign-in';

  return (
    <div className="landing" id="home">
      <header className="landing-header">
        <div className="landing-container landing-nav">
          {signedIn ? <p className="landing-location">ARobiX AI Pvt. Ltd. · Nashik</p> : <Brand href="#home" />}
          <nav aria-label="Main navigation">
            <a className="landing-nav-jump" href="#solutions">Solutions</a>
            <a className="landing-nav-jump" href="#how-to-start">How to start</a>
            {themeControl}
            {signedIn ? <a className="landing-button secondary-link" href="#projects">Open Workspace</a> : (
              <>
                <a className="landing-button secondary-link" href="#sign-in">Login</a>
                <a className="landing-button primary-link" href="#create-account">Get Started</a>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="landing-container landing-main">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="hero-copy landing-panel">
            <p className="landing-eyebrow">ARobiX AI Pvt. Ltd. · Nashik</p>
            <h1 id="landing-title">CCTV camera analytics</h1>
            <p className="hero-description">Tell ARobiX what you want to monitor, count, or flag in your CCTV footage. Share live camera access and follow your project from one dashboard.</p>
            <div className="hero-actions">
              <a className="landing-button primary-link" href={actionHref}>{signedIn ? 'Add project' : 'Log in'}</a>
              <a className="landing-button secondary-link" href="#how-to-start">How to start</a>
            </div>
            <CameraSafeguards />
          </div>
          <DemoVideo />
        </section>
        <UseCases />
        <Gallery media={media} />
        <div className="landing-start-grid">
          <GettingStarted signedIn={signedIn} />
          <section className="landing-cta landing-panel" aria-labelledby="cta-title">
            <div className="examples-heading">
              <h2 id="cta-title">Ready to connect your camera?</h2>
              <p>{signedIn ? 'Send your requirements and first photo to start a project.' : 'Sign in to send your requirements and first photo. Your project dashboard is ready right after you submit.'}</p>
            </div>
            <a className="landing-button primary-link" href={actionHref}>{signedIn ? 'Add project' : 'Sign in'}</a>
          </section>
        </div>
      </main>
      <LandingFooter signedIn={signedIn} />
    </div>
  );
}
