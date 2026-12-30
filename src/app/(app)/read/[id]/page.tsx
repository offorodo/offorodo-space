import { ArticleReader } from "./ArticleReader";

export const metadata = { title: "Reading · Offorodo Space", robots: { index: false } };

export default async function ReadPage({ params }: { params: Promise<{ id: string }> }) {
  return <ArticleReader id={(await params).id} />;
}
