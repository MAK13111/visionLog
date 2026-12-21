const useCases = [
  {
    title: 'People in monitored areas',
    detail: 'Flag when someone enters a selected area, such as a production aisle or a restricted zone.',
    image: 'people-monitored-area',
    alt: 'A worker inside a marked production aisle with a detection box.',
  },
  {
    title: 'Possible sleep or inactivity',
    detail: 'Flag visible cues, such as someone resting their head on a desk for an extended period, for a person to review.',
    image: 'resting-at-desk',
    alt: 'A person resting their head on folded arms inside an amber detection box.',
  },
  {
    title: 'Worker helmet and uniform checks',
    detail: 'Check whether required hard hats and work uniforms are visible as workers enter a designated area.',
    image: 'ppe-check',
    alt: 'Two workers marked with green PPE available and red PPE absent boxes.',
  },
  {
    title: 'Vehicle activity at the entry gate',
    detail: 'Monitor vehicles as they enter or leave through the gate lane.',
    image: 'vehicle-entry-gate',
    alt: 'A car with a detection box passing a vehicle gate barrier.',
  },
  {
    title: 'Pedestrian activity at the entry gate',
    detail: 'Monitor people crossing a pedestrian gate or a marked walkway near the entrance.',
    image: 'entry-gate',
    alt: 'People walking through an entry gate with detection boxes around them.',
  },
  {
    title: 'Custom',
    detail: 'Describe what you want to measure or flag and share one photo of your camera’s view. ARobiX will review what’s possible.',
  },
];

const safeguards = [
  ['Encrypted camera credentials', 'Stored encrypted at rest. The portal does not display saved credentials.'],
  ['Consent-controlled camera access', 'ARobiX can review a live feed only after you grant access.'],
  ['Close connection anytime', 'Closing camera access stops the stream and deletes stored camera credentials.'],
];

const steps = [
  ['Sign in', 'Create a profile and verify your email when prompted. Open Workspace and choose Add project.'],
  ['Send requirements and a photo', 'Say what to monitor, count, or flag. Upload one photo of the camera’s view and select Submit request.'],
  ['Share the live camera when ready', 'Open your project and find Live camera access. Enter your camera details, select Test connection, then grant access with Share camera.'],
  ['Track review and demo', 'Follow the review and demo in your dashboard. Use Close camera access to stop sharing.'],
];

export function CameraSafeguards() {
  return (
    <ul className="safeguards-grid" aria-label="Camera access safeguards">
      {safeguards.map(([title, detail]) => (
        <li key={title}><span><strong>{title}.</strong> {detail}</span></li>
      ))}
    </ul>
  );
}

export function UseCases() {
  return (
    <section id="examples" className="landing-examples landing-panel" aria-labelledby="examples-title">
      <div className="landing-section-heading">
        <div className="examples-heading">
          <h2 id="examples-title">CCTV analytics use cases</h2>
          <p>Explore what you can monitor with your CCTV cameras, or describe a use case of your own.</p>
        </div>
        <a href="#solutions">CCTV analytics gallery <span aria-hidden="true">→</span></a>
      </div>
      <ul className="landing-info-grid use-case-grid">
        {useCases.map(({ title, detail, image }) => (
          <li className="landing-info-card" key={title}>
            <h3 className={image ? undefined : 'example-category'}>{title}</h3>
            <p>{detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GettingStarted({ signedIn }) {
  return (
    <section id="how-to-start" className="landing-start landing-panel" aria-labelledby="start-title">
      <div className="landing-section-heading">
        <h2 id="start-title">How to start</h2>
        <details className="camera-guide">
          <summary>Camera setup guide</summary>
          <p>Use a reachable RTSP or RTSPS address and have the camera username and password ready. Ask ARobiX to approve the endpoint before testing your feed. Share only a camera you have permission to use.</p>
        </details>
      </div>
      <ol className="landing-info-grid steps-grid">
        {steps.map(([title, detail], index) => (
          <li className="landing-info-card" key={title}>
            <h3>{index === 0 && signedIn ? 'Open your workspace' : title}</h3>
            <p>{index === 0 && signedIn ? 'Open Workspace from the sidebar to add or manage your projects.' : detail}</p>
            {index === 0 && <a href={signedIn ? '#new-project' : '#sign-in'}>{signedIn ? 'Add project' : 'Sign in'}</a>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Gallery({ media }) {
  const examples = useCases.filter(example => example.image);

  return (
    <section id="solutions" className="landing-gallery landing-panel" aria-labelledby="gallery-title">
      <div className="examples-heading">
        <h2 id="gallery-title">ARobiX Solutions</h2>
        <p>Examples of what you can monitor with your CCTV camera.</p>
      </div>
      <div className="gallery-viewport">
        <div className="gallery-track">
          {[false, true].map(duplicate => (
            <ul key={duplicate ? 'repeat' : 'original'} className={duplicate ? 'gallery-cards gallery-repeat' : 'gallery-cards'}
              aria-hidden={duplicate || undefined}>
              {examples.map(({ title, image, alt }) => (
                <li key={image}>
                  <figure className="example-card">
                    <img src={media + image + '.jpg'} alt={duplicate ? '' : alt} decoding="async" />
                    <figcaption>{title}</figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LandingFooter({ signedIn }) {
  return (
    <footer className="landing-footer">
      <div className="landing-container">
        <div className="footer-grid">
          <section aria-labelledby="company-title">
            <h2 id="company-title">ARobiX AI Pvt. Ltd.</h2>
            <p>Smart Industrial Automation, Robotics &amp; AI Solutions for Industry 4.0 and 5.0</p>
          </section>
          <section aria-labelledby="contact-title">
            <h2 id="contact-title">Contact</h2>
            <address>
              <p>A wing, Business Hub, Ambad, Nashik, Maharashtra, India</p>
              <a href="mailto:info@arobix.in">info@arobix.in</a>
              <a href="tel:+919579301653">+91 95793 01653</a>
            </address>
          </section>
          <nav aria-labelledby="portal-title" className="footer-portal">
            <h2 id="portal-title">Portal</h2>
            <a href="#home">Home</a>
            <a href={signedIn ? '#projects' : '#sign-in'}>{signedIn ? 'Workspace' : 'Customer login'}</a>
            <details>
              <summary>Privacy</summary>
              <p>Camera credentials are stored encrypted. ARobiX staff can view a shared feed only with your consent. You can close access from your project.</p>
            </details>
            <details>
              <summary>Terms</summary>
              <p>Share only footage and cameras you have permission to use. ARobiX reviews your request and agrees on the scope of any demo or project with you.</p>
            </details>
          </nav>
        </div>
        <div className="footer-bottom">
          <p>ARobiX AI Pvt. Ltd. · Industrial Vision &amp; Automation</p>
          <p>Camera credentials are encrypted at rest and live access is controlled by your consent.</p>
        </div>
      </div>
    </footer>
  );
}
