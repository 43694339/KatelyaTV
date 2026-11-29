import { NextResponse } from 'next/server';

import { DoubanItem, DoubanResult } from '@/lib/types';

interface DoubanExploreResponse {
  total?: number;
  items?: Array<{
    id: string;
    title: string;
    card_subtitle?: string;
    pic?: {
      large?: string;
      normal?: string;
    };
    rating?: {
      value?: number;
    };
  }>;
}

export const runtime = 'edge';

// 从 "2007 / 中国大陆 / 剧情 历史" 里取年份
function parseYear(subtitle?: string): string {
  if (!subtitle) return '';
  const first = subtitle.split('/')[0]?.trim() ?? '';
  const match = first.match(/^(\d{4})/);
  return match ? match[1] : '';
}

async function fetchDoubanData(url: string): Promise<DoubanExploreResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  const fetchOptions = {
    signal: controller.signal,
    headers: {
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      Referer: 'https://m.douban.com/',
      Accept: 'application/json, text/plain, */*',
    },
  };

  try {
    const response = await fetch(url, fetchOptions);
    clearTimeout(timeoutId);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return (await response.json()) as DoubanExploreResponse;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

// 豆瓣「选片」接口：支持按标签深翻，最多 500 条，含大量老片
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const kindParam = searchParams.get('kind') === 'movie' ? 'movie' : 'tv';
  const tag = searchParams.get('tag') || '';
  const sort = searchParams.get('sort') || 'S';
  const start = parseInt(searchParams.get('start') || '0', 10);
  const count = Math.min(parseInt(searchParams.get('count') || '20', 10), 40);

  if (start < 0 || count < 1) {
    return NextResponse.json(
      { code: 400, message: '参数不合法', list: [] } as DoubanResult,
      { status: 400 }
    );
  }

  const url =
    `https://m.douban.com/rexxar/api/v2/${kindParam}/recommend` +
    `?refresh=0&start=${start}&count=${count}` +
    `&tags=${encodeURIComponent(tag)}&sort=${encodeURIComponent(sort)}`;

  try {
    const data = await fetchDoubanData(url);

    const list: DoubanItem[] = (data.items ?? []).map((item) => ({
      id: String(item.id),
      title: item.title,
      poster: item.pic?.large || item.pic?.normal || '',
      rate: item.rating?.value ? item.rating.value.toFixed(1) : '',
      year: parseYear(item.card_subtitle),
    }));

    return NextResponse.json({
      code: 200,
      message: '获取成功',
      list,
      total: data.total ?? 500,
    });
  } catch (error) {
    return NextResponse.json(
      {
        code: 500,
        message: `获取豆瓣片库数据失败: ${
          error instanceof Error ? error.message : '未知错误'
        }`,
        list: [],
      } as DoubanResult,
      { status: 500 }
    );
  }
}
