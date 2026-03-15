import SiteHeader from "@/components/SiteHeader";
import { Mail, Phone, MapPin, Clock, Shield, FileText, Lock } from "lucide-react";

const Contact = () => {
  return (
    <>
      <SiteHeader />
        <div className="min-h-screen pt-[72px] bg-background">
          <div className="max-w-5xl mx-auto px-4 py-10 space-y-12">
            {/* Hero */}
            <div className="text-center space-y-3">
              <h1 className="text-3xl font-extrabold text-foreground">Contact Us</h1>
              <p className="text-muted-foreground text-sm max-w-xl mx-auto">
                We're here to help. Reach out to our team for any questions, support, or feedback.
              </p>
            </div>

            {/* Contact Info Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-card border border-border rounded-lg p-6 text-center space-y-3">
                <div className="w-12 h-12 bg-bet-blue rounded-full flex items-center justify-center mx-auto">
                  <Mail size={20} className="text-bet-blue-foreground" />
                </div>
                <h3 className="font-bold text-foreground text-sm">Email Us</h3>
                <a href="mailto:betmali.ug@gmail.com" className="text-bet-blue text-sm font-semibold hover:underline">
                  betmali.ug@gmail.com
                </a>
              </div>
              <div className="bg-card border border-border rounded-lg p-6 text-center space-y-3">
                <div className="w-12 h-12 bg-accent rounded-full flex items-center justify-center mx-auto">
                  <Phone size={20} className="text-accent-foreground" />
                </div>
                <h3 className="font-bold text-foreground text-sm">Call Us</h3>
                <a href="tel:+256789816447" className="text-bet-blue text-sm font-semibold hover:underline">
                  +256 789 816 447
                </a>
              </div>
              <div className="bg-card border border-border rounded-lg p-6 text-center space-y-3">
                <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center mx-auto">
                  <MapPin size={20} className="text-primary-foreground" />
                </div>
                <h3 className="font-bold text-foreground text-sm">Location</h3>
                <p className="text-muted-foreground text-sm">Kampala, Uganda</p>
              </div>
            </div>

            {/* Contact Form */}
            <div className="bg-card border border-border rounded-lg p-8">
              <h2 className="text-xl font-bold text-foreground mb-6">Send Us a Message</h2>
              <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1 block">Full Name</label>
                    <input type="text" placeholder="Your name" className="w-full h-10 border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1 block">Email</label>
                    <input type="email" placeholder="Your email" className="w-full h-10 border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground mb-1 block">Subject</label>
                  <input type="text" placeholder="What is this about?" className="w-full h-10 border border-border rounded px-3 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground mb-1 block">Message</label>
                  <textarea placeholder="Your message..." rows={5} className="w-full border border-border rounded px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:border-bet-blue resize-none" />
                </div>
                <button type="submit" className="bg-bet-blue text-bet-blue-foreground font-bold text-sm px-8 py-3 rounded hover:opacity-90 transition-opacity cursor-pointer">
                  SEND MESSAGE
                </button>
              </form>
            </div>

            {/* Operating Hours */}
            <div className="bg-card border border-border rounded-lg p-6">
              <div className="flex items-center gap-3 mb-4">
                <Clock size={20} className="text-accent" />
                <h2 className="text-lg font-bold text-foreground">Operating Hours</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Monday - Friday</span>
                  <span className="font-semibold text-foreground">8:00 AM - 10:00 PM (EAT)</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Saturday - Sunday</span>
                  <span className="font-semibold text-foreground">9:00 AM - 11:00 PM (EAT)</span>
                </div>
              </div>
            </div>

            {/* Company Info */}
            <div className="bg-primary text-primary-foreground rounded-lg p-8" id="company">
              <h2 className="text-xl font-bold mb-4">About BetMali</h2>
              <p className="text-sm leading-relaxed opacity-90 mb-4">
                BetMali is a licensed online sports betting platform operating in Uganda. We are committed to providing a safe, secure, and enjoyable betting experience for all our users. Our platform offers competitive odds across a wide range of sports including Soccer, Basketball, Cricket, and Boxing.
              </p>
              <p className="text-sm leading-relaxed opacity-90">
                BetMali is operated by BetMali Uganda Limited, a company registered and licensed to operate in Uganda under the relevant gaming and betting regulations. We adhere to all local laws and promote responsible gambling.
              </p>
              <div className="mt-6 pt-4 border-t border-primary-foreground/20 text-xs opacity-70">
                <p>© {new Date().getFullYear()} BetMali Uganda Limited. All rights reserved.</p>
                <p className="mt-1">Email: betmali.ug@gmail.com | Phone: +256 789 816 447</p>
              </div>
            </div>

            {/* Terms & Conditions */}
            <div className="bg-card border border-border rounded-lg p-8" id="terms">
              <div className="flex items-center gap-3 mb-6">
                <FileText size={22} className="text-bet-blue" />
                <h2 className="text-xl font-bold text-foreground">Terms & Conditions</h2>
              </div>
              <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
                <div>
                  <h3 className="font-bold text-foreground mb-1">1. Eligibility</h3>
                  <p>You must be at least 25 years of age and a resident of Uganda to use our services. By registering an account, you confirm that you meet these requirements and that all information provided is accurate and truthful.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">2. Account Registration</h3>
                  <p>Each user is permitted to create only one account. Multiple accounts are prohibited and may result in suspension or closure. You are responsible for maintaining the confidentiality of your login credentials.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">3. Deposits & Withdrawals</h3>
                  <p>All deposits and withdrawals are processed in Ugandan Shillings (UGX) via Mobile Money or approved payment methods. Minimum deposit and withdrawal amounts apply. Processing times may vary depending on the payment provider.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">4. Betting Rules</h3>
                  <p>All bets are subject to the odds displayed at the time of bet placement. Once confirmed, bets cannot be cancelled or modified. BetMali reserves the right to void bets placed in error or in cases of suspicious activity.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">5. Responsible Gambling</h3>
                  <p>BetMali promotes responsible gambling. We provide tools to set deposit limits, self-exclusion options, and links to support organizations. If you feel you may have a gambling problem, please seek help immediately.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">6. Limitation of Liability</h3>
                  <p>BetMali shall not be liable for any losses arising from the use of our platform, technical malfunctions, or force majeure events. Our maximum liability is limited to the amount held in your account at the time of the incident.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">7. Amendments</h3>
                  <p>BetMali reserves the right to update these Terms & Conditions at any time. Continued use of the platform constitutes acceptance of any changes. Users will be notified of significant updates via email or on-site notification.</p>
                </div>
              </div>
            </div>

            {/* Privacy Policy */}
            <div className="bg-card border border-border rounded-lg p-8 mb-10" id="privacy">
              <div className="flex items-center gap-3 mb-6">
                <Lock size={22} className="text-accent" />
                <h2 className="text-xl font-bold text-foreground">Privacy Policy</h2>
              </div>
              <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
                <div>
                  <h3 className="font-bold text-foreground mb-1">1. Information We Collect</h3>
                  <p>We collect personal information including your name, phone number, email address, date of birth, and payment details when you register and use our services. We also collect usage data such as betting history, device information, and IP address.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">2. How We Use Your Information</h3>
                  <p>Your information is used to provide and improve our services, process transactions, verify your identity, comply with legal obligations, prevent fraud, and communicate important updates about your account and our services.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">3. Data Security</h3>
                  <p>We implement industry-standard security measures including encryption, secure servers, and access controls to protect your personal data. However, no method of transmission over the internet is 100% secure.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">4. Data Sharing</h3>
                  <p>We do not sell your personal data to third parties. We may share information with payment processors, regulatory authorities, and law enforcement when required by law or to protect our legitimate interests.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">5. Cookies</h3>
                  <p>We use cookies and similar technologies to enhance your experience, analyze usage patterns, and deliver personalized content. You can manage cookie preferences through your browser settings.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">6. Your Rights</h3>
                  <p>You have the right to access, correct, or delete your personal data. You may also request data portability or object to certain processing activities. Contact us at betmali.ug@gmail.com to exercise these rights.</p>
                </div>
                <div>
                  <h3 className="font-bold text-foreground mb-1">7. Contact for Privacy Concerns</h3>
                  <p>For any privacy-related questions or concerns, please contact our Data Protection Officer at betmali.ug@gmail.com or call +256 789 816 447.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
    </>
  );
};

export default Contact;
