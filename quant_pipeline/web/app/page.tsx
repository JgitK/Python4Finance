import { Footer } from "@/components/Footer";
import { MenuBar } from "@/components/MenuBar";
import { BasketTray } from "@/components/ui";
import Opening from "@/components/chapters/00-opening";
import { FragileChapter, TameChapter } from "@/components/chapters/05b-tame";
import { FindChapter } from "@/components/chapters/story/FindChapter";
import { MixChapter } from "@/components/chapters/story/MixChapter";
import { PortfolioChapter } from "@/components/chapters/story/PortfolioChapter";
import { Providers } from "./providers";

// The page tells one story in five chapters:
//   1 find the candidates (momentum, with Ichimoku as a timing view)
//   2 the best mix (the covariance matrix and the efficient frontier)
//   3 it's fragile (the optimizer with no rules)
//   4 tame it (no shorts, a cap, a pull to the mean by uncertainty)
//   5 your portfolio (weights, dollars or shares, and how much to trust it)
// The older chapters (03-risk, the two-stock curve of 04-together, 07-trust)
// stay in components/chapters/ and are off the page. Import one here to
// show it again.

export default function Home() {
  return (
    <Providers>
      <MenuBar />
      <main>
        <Opening />
        <FindChapter />
        <MixChapter />
        <FragileChapter />
        <TameChapter />
        <PortfolioChapter />
      </main>
      <Footer />
      <BasketTray />
    </Providers>
  );
}
