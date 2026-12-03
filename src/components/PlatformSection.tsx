import * as React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselApi,
} from "@/components/ui/carousel";
import Autoplay from "embla-carousel-autoplay";
import { supabase } from "@/integrations/supabase/client";

interface PreOrderSlide {
  key: string;
  name: string;
  image: string;
  releaseDate: string;
}

const MAX_SLIDES = 3;

// "Fable Premium Edition - Xbox - Global" -> "Fable"
const baseGameName = (title: string) =>
  title
    .replace(/\s+-\s+(PC|Xbox|PlayStation|Nintendo|Switch|Mac|Linux)\b.*$/i, "")
    .replace(/\b(standard|premium|deluxe|ultimate|gold|complete|collector'?s|digital)\s+(plus\s+)?edition\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

// Only real, upcoming pre-orders: release date still in the future and purchasable.
const fetchPreOrderSlides = async (): Promise<PreOrderSlide[]> => {
  const { data: ap } = await supabase
    .from("allowed_products")
    .select("id, title, image_url, release_date")
    .not("release_date", "is", null)
    .not("image_url", "is", null)
    .gt("release_date", new Date().toISOString())
    .order("release_date", { ascending: true })
    .limit(120);
  if (!ap || ap.length === 0) return [];

  const { data: kp } = await supabase.rpc("get_public_kinguin_by_ids", { _ids: ap.map((p) => p.id) });
  const price = new Map<string, number>();
  (kp as any[] | null)?.forEach((k) => price.set(k.allowed_product_id, Number(k.sell_price) || 0));

  // One entry per game (highest priced edition as a proxy for the headline title).
  const byGame = new Map<string, PreOrderSlide & { price: number }>();
  for (const p of ap) {
    if (!price.has(p.id) || !p.image_url) continue;
    const name = baseGameName(p.title);
    const key = name.toLowerCase();
    const prev = byGame.get(key);
    const pr = price.get(p.id) || 0;
    if (!prev || pr > prev.price) {
      byGame.set(key, { key, name, image: p.image_url, releaseDate: p.release_date!, price: pr });
    }
  }
  return [...byGame.values()].sort((a, b) => b.price - a.price).slice(0, MAX_SLIDES);
};

const PlatformSection = () => {
  const { t } = useTranslation();
  const [api, setApi] = React.useState<CarouselApi>();
  const [current, setCurrent] = React.useState(0);
  const { data: slides = [] } = useQuery({
    queryKey: ["home-carousel-preorders"],
    queryFn: fetchPreOrderSlides,
    staleTime: 10 * 60 * 1000,
  });

  const plugin = React.useRef(Autoplay({ delay: 5000, stopOnInteraction: false }));

  React.useEffect(() => {
    if (!api) return;
    api.on("select", () => setCurrent(api.selectedScrollSnap()));
  }, [api]);

  if (slides.length === 0) return null;

  return (
    <section className="py-6">
      <div className="container mx-auto px-4">
        <Carousel
          setApi={setApi}
          plugins={[plugin.current]}
          className="w-full relative group"
          opts={{ loop: slides.length > 1, align: "start" }}
        >
          <CarouselContent className="-ml-0 select-none">
            {slides.map((s) => (
              <CarouselItem key={s.key} className="pl-0">
                <Link
                  to={`/search?q=${encodeURIComponent(s.name)}`}
                  className="relative block h-[350px] md:h-[500px] lg:h-[600px] rounded-2xl overflow-hidden shadow-2xl"
                  aria-label={`Pre-order ${s.name} — explore options`}
                >
                  <img
                    src={s.image}
                    alt={`${s.name} Pre-Order`}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
                  <div className="absolute inset-0 flex flex-col items-start justify-center px-8 md:px-16 gap-4 md:gap-6">
                    <div className="flex gap-2">
                      <span className="inline-flex items-center px-3 py-1 rounded-md bg-primary text-primary-foreground font-display text-[10px] md:text-xs font-bold tracking-[0.2em] shadow-lg animate-pulse uppercase">
                        {t("home.gta.preOrder")}
                      </span>
                      <span className="inline-flex items-center px-3 py-1 rounded-md bg-white/20 text-white font-display text-[10px] md:text-xs font-bold tracking-[0.15em] shadow-lg uppercase backdrop-blur">
                        {new Date(s.releaseDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    </div>
                    <h2 className="font-display text-3xl sm:text-5xl md:text-7xl font-black text-white tracking-widest drop-shadow-2xl leading-none uppercase">
                      {s.name}
                    </h2>
                    <button className="h-12 px-10 rounded-md gradient-primary font-display text-sm md:text-base font-bold tracking-wider text-primary-foreground box-glow hover:opacity-90 transition-all uppercase">
                      {t("home.gta.cta")}
                    </button>
                  </div>
                </Link>
              </CarouselItem>
            ))}
          </CarouselContent>

          {slides.length > 1 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2 z-20">
              {slides.map((s, index) => (
                <button
                  key={s.key}
                  aria-label={`Slide ${index + 1}`}
                  className={`w-12 h-1.5 rounded-full transition-all duration-300 ${
                    current === index ? "bg-primary w-16" : "bg-white/30 hover:bg-white/50"
                  }`}
                  onClick={() => api?.scrollTo(index)}
                />
              ))}
            </div>
          )}
        </Carousel>
      </div>
    </section>
  );
};

export default PlatformSection;
