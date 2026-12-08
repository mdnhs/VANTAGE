'use client';

import { whatsappHref } from '@/features/quote-requests/utils/whatsapp';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  Car,
  Check,
  ExternalLink,
  Euro,
  Hash,
  Mail,
  MessageSquare,
  Phone,
  Save,
  Trash2,
  Wrench,
  X,
  AlertCircle,
  MapPin,
  CalendarClock,
  UserCheck2,
  Receipt,
  CreditCard,
  Banknote,
  Building2,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { APP_ROUTES } from '@/lib/routes/app-routes';
import { SpamActions } from '@/features/enquiries/components/spam-actions';
import { spamReasonLabel } from '@/lib/enquiries/spam';
import { QuoteStatusBadge } from '../quote-status-badge';
import { QuoteSourceBadge } from '../quote-source-badge';
import { useUpdateQuoteRequest } from '../../hooks/api/mutation/use-update-quote-request';
import { useDeleteQuoteRequest } from '../../hooks/api/mutation/use-delete-quote-request';
import { useAssignees } from '../../hooks/api/query/use-assignees';
import {
  PIPELINE_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  type QuoteRequest,
  type QuoteStatus,
  type PaymentStatus,
  type PaymentMethod,
} from '../../types';
import { formatFullDate, formatServiceType, getAvatarColor, getInitials } from './quote-inbox-formatters';
import { quoteReplySubject, replyMailto, useSiteName } from '@/components/admin/shell/site-name-context';

interface QuoteInboxDetailProps {
  quote: QuoteRequest;
  onCloseMobile?: () => void;
  onDeleted?: (id: string) => void;
  // Shown as its own page rather than as the reading pane beside the list.
  standalone?: boolean;
}

function toDatetimeLocal(isoStr?: string | Date | null): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatReadableDateTime(isoStr?: string | Date | null): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const PAYMENT_METHOD_ICONS: Record<PaymentMethod, React.ElementType> = {
  card: CreditCard,
  cash: Banknote,
  bank_transfer: Building2,
  insurance_billing: ShieldCheck,
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  card: 'Credit / Debit Card',
  cash: 'Cash at Counter',
  bank_transfer: 'Bank Transfer (EFT)',
  insurance_billing: 'Insurance Claim Direct',
};

const PAYMENT_STATUS_CONFIG: Record<PaymentStatus, { label: string; badgeClass: string; dotClass: string }> = {
  unpaid: {
    label: 'Unpaid',
    badgeClass: 'bg-red-500/10 text-red-500 border-red-500/20',
    dotClass: 'bg-red-500',
  },
  partially_paid: {
    label: 'Partially Paid',
    badgeClass: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    dotClass: 'bg-amber-500',
  },
  paid_in_full: {
    label: 'Paid in Full',
    badgeClass: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    dotClass: 'bg-emerald-500',
  },
};

const CARD = 'flex flex-col gap-4 rounded-xl border border-border/80 bg-card p-4 shadow-xs @lg:p-5';

function Affix({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className='relative *:data-[slot=input]:pl-9'>
      <Icon className='pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground' />
      {children}
    </div>
  );
}

const euro = (n: number) => `€${n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function SectionTitle({ icon: Icon, title, hint }: { icon: React.ElementType; title: string; hint: string }) {
  return (
    <div className='flex min-w-0 items-center gap-3'>
      <div className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground'>
        <Icon className='size-4' />
      </div>
      <div className='min-w-0'>
        <h3 className='text-sm font-semibold text-foreground'>{title}</h3>
        <p className='text-xs text-muted-foreground'>{hint}</p>
      </div>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ElementType;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className='flex min-w-0 gap-2.5'>
      <Icon className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
      <div className='min-w-0'>
        <dt className='text-xs text-muted-foreground'>{label}</dt>
        <dd className='text-foreground'>{children}</dd>
      </div>
    </div>
  );
}

export function QuoteInboxDetail({ quote, onCloseMobile, onDeleted, standalone }: QuoteInboxDetailProps) {
  const router = useRouter();
  const siteName = useSiteName();
  // State initialization
  const [status, setStatus] = useState<QuoteStatus>(quote.status as QuoteStatus);
  const [estimatedCost, setEstimatedCost] = useState<string>(quote.estimatedCost ?? '');
  const [adminNotes, setAdminNotes] = useState<string>(quote.adminNotes ?? '');
  const [address, setAddress] = useState<string>(quote.address ?? '');
  const [city, setCity] = useState<string>(quote.city ?? '');
  const [eircode, setEircode] = useState<string>(quote.eircode ?? '');
  const [assignedUserId, setAssignedUserId] = useState<string>(quote.assignedUserId ?? 'unassigned');
  const [inspectionDate, setInspectionDate] = useState<string>(toDatetimeLocal(quote.inspectionDate));
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>((quote.paymentStatus as PaymentStatus) ?? 'unpaid');
  const [paidAmount, setPaidAmount] = useState<string>(quote.paidAmount ?? '0.00');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>((quote.paymentMethod as PaymentMethod) ?? 'card');
  const [invoiceNumber, setInvoiceNumber] = useState<string>(quote.invoiceNumber ?? '');
  const [completedAt, setCompletedAt] = useState<string>(toDatetimeLocal(quote.completedAt));

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  const { data: adminUsers } = useAssignees();
  const updateQuote = useUpdateQuoteRequest(quote.id);
  const deleteQuote = useDeleteQuoteRequest();

  const phoneDigits = quote.phone.replace(/[^\d+]/g, '');

  // Quick Status Change from top dropdown
  const handleStatusChange = async (newStatus: QuoteStatus) => {
    setStatus(newStatus);
    await updateQuote.mutateAsync({ status: newStatus });
  };

  // Quick Staff Assignment
  const handleStaffChange = async (newStaffId: string) => {
    setAssignedUserId(newStaffId);
    await updateQuote.mutateAsync({
      assignedUserId: newStaffId === 'unassigned' ? null : newStaffId,
    });
  };

  // Quick Inspection Schedule Update
  const handleInspectionChange = async (val: string) => {
    setInspectionDate(val);
    await updateQuote.mutateAsync({
      inspectionDate: val ? new Date(val).toISOString() : null,
    });
  };

  // Quick Full Settlement Action
  const handleMarkPaidInFull = async () => {
    const cost = estimatedCost || '0.00';
    setPaidAmount(cost);
    setPaymentStatus('paid_in_full');
    await updateQuote.mutateAsync({
      paidAmount: cost ? parseFloat(cost) : 0,
      paymentStatus: 'paid_in_full',
    });
  };

  // Quick Handover Action
  const handleMarkHandedOver = async () => {
    const nowIso = new Date().toISOString();
    setCompletedAt(toDatetimeLocal(nowIso));
    setStatus('completed');
    await updateQuote.mutateAsync({
      status: 'completed',
      completedAt: nowIso,
    });
  };

  // Save full workshop notes & Phase 3 fields
  const handleSaveWorkshopNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(false);

    await updateQuote.mutateAsync({
      status,
      estimatedCost: estimatedCost ? parseFloat(estimatedCost) : null,
      adminNotes: adminNotes.trim() ? adminNotes.trim() : null,
      address: address.trim() ? address.trim() : null,
      city: city.trim() ? city.trim() : null,
      eircode: eircode.trim() ? eircode.trim().toUpperCase() : null,
      assignedUserId: assignedUserId === 'unassigned' ? null : assignedUserId,
      inspectionDate: inspectionDate ? new Date(inspectionDate).toISOString() : null,
      paymentStatus,
      paidAmount: paidAmount !== '' ? parseFloat(paidAmount) : 0,
      paymentMethod,
      invoiceNumber: invoiceNumber.trim() ? invoiceNumber.trim() : null,
      completedAt: completedAt ? new Date(completedAt).toISOString() : null,
    });

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleDelete = () => {
    if (window.confirm(`Delete quote request from "${quote.name}"? This cannot be undone.`)) {
      deleteQuote.mutate(quote.id, {
        onSuccess: () => {
          if (standalone) router.push(APP_ROUTES.leads.quotes.index);
          else onDeleted?.(quote.id);
        },
      });
    }
  };

  // Financial calculations
  const totalCostNum = parseFloat(estimatedCost) || 0;
  const paidAmountNum = parseFloat(paidAmount) || 0;
  const balanceDue = Math.max(0, totalCostNum - paidAmountNum);
  const isSettled = totalCostNum > 0 && paidAmountNum >= totalCostNum;

  // Google Maps address lookup link
  const addressQuery = [address || quote.address, city || quote.city, eircode || quote.eircode, 'Ireland']
    .filter(Boolean)
    .join(', ');
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`;
  const hasAddress = Boolean(address || quote.address || city || quote.city || eircode || quote.eircode);

  // Assigned staff representation
  const currentAssignedStaff = adminUsers?.find((u) => u.id === assignedUserId) || quote.assignedUser;

  return (
    <div
      className={cn(
        '@container flex w-full min-w-0 flex-col',
        // The page scrolls as a whole; only the reading pane beside the list scrolls inside itself.
        standalone ? 'mx-auto max-w-6xl' : 'h-full flex-1 overflow-y-auto bg-background',
      )}
    >
      {/* Top Action Toolbar */}
      <div
        className={cn(
          'flex w-full flex-wrap items-center justify-between gap-2 border-border/70 px-4 py-2.5',
          standalone ? 'rounded-xl border bg-card shadow-xs' : 'sticky top-0 z-20 border-b bg-background',
        )}
      >
        {/* Left: Mobile Back Button & Status Dropdown */}
        <div className='flex items-center gap-2'>
          {standalone && (
            <Link
              href={APP_ROUTES.leads.quotes.index}
              className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-8 gap-1 px-2 text-xs')}
            >
              <ArrowLeft className='size-3.5' />
              <span>All quotes</span>
            </Link>
          )}
          {onCloseMobile && (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={onCloseMobile}
              className='h-8 gap-1 px-2 text-xs lg:hidden'
            >
              <ArrowLeft className='size-3.5' />
              <span>Inbox</span>
            </Button>
          )}

          <Select
            value={status}
            disabled={updateQuote.isPending}
            onValueChange={(val) => {
              if (val) handleStatusChange(val as QuoteStatus);
            }}
          >
            <SelectTrigger className='h-8 w-[180px] text-xs'>
              <SelectValue>
                <QuoteStatusBadge status={status} spamReason={quote.spamReason} />
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PIPELINE_STATUSES.map((s) => (
                <SelectItem key={s} value={s} className='text-xs'>
                  <QuoteStatusBadge status={s} />
                </SelectItem>
              ))}
              <SelectItem key='spam' value='spam' className='text-xs'>
                <QuoteStatusBadge status='spam' />
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Right: Fast Contact & Actions */}
        <div className='flex flex-wrap items-center gap-1.5'>
          {/* WhatsApp Direct */}
          <a
            href={whatsappHref(quote.phone)}
            target='_blank'
            rel='noopener noreferrer'
            title='Chat with customer on WhatsApp'
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'h-8 gap-1.5 border-emerald-500/30 px-2.5 text-xs text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400',
            )}
          >
            <MessageSquare className='size-3.5' />
            <span className='hidden @xl:inline'>WhatsApp</span>
          </a>

          {/* Call Customer */}
          <a
            href={`tel:${phoneDigits}`}
            title='Call customer phone'
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'h-8 gap-1.5 border-blue-500/30 px-2.5 text-xs text-blue-600 hover:bg-blue-500/10 dark:text-blue-400',
            )}
          >
            <Phone className='size-3.5' />
            <span className='hidden @xl:inline'>Call</span>
          </a>

          {quote.email && (
            <>
              {/* Email Reply */}
              <a
                href={replyMailto(quote.email, quoteReplySubject(siteName))}
                title='Reply via email'
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground',
                )}
              >
                <Mail className='size-3.5' />
                <span className='hidden @xl:inline'>Email</span>
              </a>
            </>
          )}

          {/* Full Page Link */}
          {!standalone && (
            <Link
              href={APP_ROUTES.leads.quotes.details(quote.id)}
              title='Open standalone page'
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'icon' }),
                'size-8 text-muted-foreground hover:text-foreground',
              )}
            >
              <ExternalLink className='size-3.5' />
            </Link>
          )}

          <SpamActions
            kind='quote'
            id={quote.id}
            status={quote.status}
            spamReason={quote.spamReason}
            hasBilling={Boolean(invoiceNumber || paymentStatus !== 'unpaid' || paidAmountNum > 0 || paymentMethod)}
          />

          {/* Delete Quote */}
          <Button
            type='button'
            variant='ghost'
            size='icon'
            title='Delete inquiry'
            disabled={deleteQuote.isPending}
            onClick={handleDelete}
            className='size-8 text-destructive hover:bg-destructive/10'
          >
            <Trash2 className='size-3.5' />
          </Button>
        </div>
      </div>

      {/* Main Reading & Management Body */}
      <div className={cn('flex w-full flex-col gap-4', standalone ? 'pt-4' : 'p-4')}>
        {quote.status === 'spam' && (
          <div className='rounded-xl bg-danger-soft p-3 text-sm text-danger'>
            Held as spam: {spamReasonLabel(quote.spamReason)}.
          </div>
        )}
        {/* Who sent it, and when */}
        <div className={cn(CARD, 'flex-row items-center')}>
          <div className='flex min-w-0 items-center gap-3.5'>
            <div
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-full border text-sm font-bold shadow-xs',
                getAvatarColor(quote.name),
              )}
            >
              {getInitials(quote.name)}
            </div>

            <div className='flex flex-col gap-1'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='text-lg font-bold tracking-tight text-foreground @lg:text-xl'>{quote.name}</h2>
                <QuoteSourceBadge source={quote.source} />
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                    PAYMENT_STATUS_CONFIG[paymentStatus]?.badgeClass ?? 'bg-muted text-muted-foreground',
                  )}
                >
                  <span className={cn('size-1.5 rounded-full', PAYMENT_STATUS_CONFIG[paymentStatus]?.dotClass)} />
                  {PAYMENT_STATUS_CONFIG[paymentStatus]?.label ?? paymentStatus}
                </span>
              </div>

              <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                <Calendar className='size-3 shrink-0' />
                <span>{formatFullDate(quote.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className='grid grid-cols-1 items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_17rem]'>
          {/* What the customer sent */}
          <section className={cn(CARD, '@container min-w-0')}>
            <SectionTitle icon={Wrench} title='Enquiry' hint='What the customer sent.' />

            <p className='rounded-lg bg-muted/40 p-4 text-sm leading-relaxed whitespace-pre-wrap text-foreground'>
              {quote.description || (
                <span className='text-muted-foreground italic'>No damage notes were written by the customer.</span>
              )}
            </p>

            {quote.photos.length > 0 && (
              <div className='flex flex-col gap-2.5'>
                <div className='flex flex-wrap items-center justify-between gap-1'>
                  <span className='text-xs font-semibold text-foreground'>Photos ({quote.photos.length})</span>
                  <span className='text-xs text-muted-foreground'>Click a photo to enlarge</span>
                </div>
                <div className='grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-4'>
                  {quote.photos.map(({ url }, idx) => (
                    <button
                      key={idx}
                      type='button'
                      onClick={() => setSelectedPhoto(url)}
                      className='group relative aspect-4/3 overflow-hidden rounded-lg border border-border bg-black transition-colors hover:border-red-500/50'
                    >
                      <Image
                        src={url}
                        alt={`Damage image ${idx + 1}`}
                        fill
                        sizes='(max-width: 768px) 50vw, 25vw'
                        className='object-cover transition-transform duration-300 group-hover:scale-105'
                      />
                      <span className='absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100'>
                        <ExternalLink className='size-4 text-white' />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Side column on a wide page; sits under the enquiry when narrow */}
          <aside className='flex min-w-0 flex-col gap-4 @3xl:sticky @3xl:top-0 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1'>
            <section className={CARD}>
              <h3 className='text-sm font-semibold text-foreground'>Customer</h3>
              <dl className='flex flex-col gap-3 text-sm'>
                <Detail icon={Phone} label='Phone'>
                  <a href={`tel:${phoneDigits}`} className='font-mono hover:underline'>
                    {quote.phone}
                  </a>
                </Detail>
                {quote.email && (
                  <Detail icon={Mail} label='Email'>
                    <a href={`mailto:${quote.email}`} className='break-all hover:underline'>
                      {quote.email}
                    </a>
                  </Detail>
                )}
                {(quote.registration || quote.make || quote.model || quote.year) && (
                  <Detail icon={Car} label='Vehicle'>
                    {[quote.year, quote.make, quote.model].filter(Boolean).join(' ')}
                    {quote.registration && (
                      <span className='mt-1 block w-fit rounded border border-neutral-300 bg-amber-400 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-black uppercase'>
                        {quote.registration}
                      </span>
                    )}
                  </Detail>
                )}
                {quote.serviceType && (
                  <Detail icon={Wrench} label='Service'>
                    {formatServiceType(quote.serviceType)}
                  </Detail>
                )}
                <Detail icon={MapPin} label='Address'>
                  {hasAddress ? (
                    <>
                      <span className='block'>
                        {[address || quote.address, city || quote.city, eircode || quote.eircode]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                      <a
                        href={googleMapsUrl}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex items-center gap-1 text-xs text-blue-600 hover:underline dark:text-blue-400'
                      >
                        <ExternalLink className='size-3' />
                        Open in Google Maps
                      </a>
                    </>
                  ) : (
                    <span className='text-muted-foreground'>Not recorded</span>
                  )}
                </Detail>
              </dl>
            </section>

            <section className={CARD}>
              <h3 className='text-sm font-semibold text-foreground'>Workshop</h3>

              <div className='flex flex-col gap-1.5'>
                <Label className='text-xs'>
                  <UserCheck2 className='size-3.5 text-muted-foreground' />
                  Assigned staff
                </Label>
                <Select
                  value={assignedUserId}
                  onValueChange={(val) => {
                    if (val) handleStaffChange(val);
                  }}
                >
                  <SelectTrigger aria-label='Assigned staff' className='w-full'>
                    <SelectValue>{currentAssignedStaff?.name ?? 'Unassigned'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='unassigned' className='text-xs'>
                      <span className='text-muted-foreground italic'>Unassigned (Workshop Pool)</span>
                    </SelectItem>
                    {adminUsers?.map((user) => (
                      <SelectItem key={user.id} value={user.id} className='text-xs'>
                        <span className='font-medium'>{user.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {currentAssignedStaff?.email && (
                  <span className='truncate text-xs text-muted-foreground'>{currentAssignedStaff.email}</span>
                )}
              </div>

              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='detail-inspectionDate' className='text-xs'>
                  <CalendarClock className='size-3.5 text-muted-foreground' />
                  Physical inspection
                </Label>
                <Input
                  id='detail-inspectionDate'
                  type='datetime-local'
                  value={inspectionDate}
                  onChange={(e) => handleInspectionChange(e.target.value)}
                  className='w-full'
                />
                <div className='flex items-center justify-between gap-2 text-xs text-muted-foreground'>
                  <span>{inspectionDate ? formatReadableDateTime(inspectionDate) : 'Not scheduled'}</span>
                  {inspectionDate && (
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      onClick={() => handleInspectionChange('')}
                      className='h-6 px-2 text-xs hover:text-destructive'
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </section>
          </aside>

          <form onSubmit={handleSaveWorkshopNotes} className='@container flex min-w-0 flex-col gap-4'>
            <section className={CARD}>
              <div className='flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3'>
                <SectionTitle icon={Receipt} title='Payment & handover' hint='Cost, payment, invoice and collection.' />

                <div className='flex flex-wrap items-center gap-2'>
                  {!isSettled && (
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={handleMarkPaidInFull}
                      disabled={updateQuote.isPending || !estimatedCost}
                      className='h-8 gap-1.5 border-emerald-500/30 text-xs text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400'
                    >
                      <CheckCircle2 className='size-3' />
                      <span>Mark Paid in Full</span>
                    </Button>
                  )}
                  {status !== 'completed' && (
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={handleMarkHandedOver}
                      disabled={updateQuote.isPending}
                      className='h-8 gap-1.5 border-blue-500/30 text-xs text-blue-600 hover:bg-blue-500/10 dark:text-blue-400'
                    >
                      <Check className='size-3' />
                      <span>Mark Handed Over</span>
                    </Button>
                  )}
                </div>
              </div>

              <dl className='grid grid-cols-1 divide-y divide-border/60 rounded-lg border border-border/70 bg-muted/20 @xs:grid-cols-3 @xs:divide-x @xs:divide-y-0'>
                {[
                  { label: 'Total cost', value: totalCostNum, tone: 'text-foreground' },
                  { label: 'Paid', value: paidAmountNum, tone: 'text-emerald-600 dark:text-emerald-400' },
                  {
                    label: isSettled ? 'Balance · settled' : 'Balance due',
                    value: balanceDue,
                    tone: balanceDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-foreground',
                  },
                ].map((total) => (
                  <div key={total.label} className='min-w-0 p-3'>
                    <dt className='text-xs text-muted-foreground'>{total.label}</dt>
                    <dd className={cn('truncate text-base font-bold tabular-nums @lg:text-xl', total.tone)}>
                      {euro(total.value)}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Invoicing, Method & Settlement Fields */}
              <div className='grid grid-cols-1 gap-3 @md:grid-cols-2 @2xl:grid-cols-3'>
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='inbox-estimatedCost' className='text-xs'>
                    Estimated cost
                  </Label>
                  <Affix icon={Euro}>
                    <Input
                      id='inbox-estimatedCost'
                      type='number'
                      step='0.01'
                      min='0'
                      placeholder='e.g. 650.00'
                      value={estimatedCost}
                      onChange={(e) => setEstimatedCost(e.target.value)}
                      className='tabular-nums'
                    />
                  </Affix>
                </div>

                {/* Payment Status */}
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='detail-paymentStatus' className='text-xs font-medium'>
                    Payment status
                  </Label>
                  <Select
                    value={paymentStatus}
                    onValueChange={(val) => {
                      if (val) setPaymentStatus(val as PaymentStatus);
                    }}
                  >
                    <SelectTrigger id='detail-paymentStatus' className='w-full'>
                      <SelectValue>{PAYMENT_STATUS_CONFIG[paymentStatus]?.label}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_STATUSES.map((ps) => (
                        <SelectItem key={ps} value={ps} className='text-xs'>
                          <span className='flex items-center gap-1.5'>
                            <span className={cn('size-1.5 rounded-full', PAYMENT_STATUS_CONFIG[ps]?.dotClass)} />
                            {PAYMENT_STATUS_CONFIG[ps]?.label ?? ps}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Paid Amount Input */}
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='detail-paidAmount' className='text-xs font-medium'>
                    Paid amount
                  </Label>
                  <Affix icon={Euro}>
                    <Input
                      id='detail-paidAmount'
                      type='number'
                      step='0.01'
                      min='0'
                      placeholder='0.00'
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className='tabular-nums'
                    />
                  </Affix>
                </div>

                {/* Payment Method */}
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='detail-paymentMethod' className='text-xs font-medium'>
                    Payment method
                  </Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(val) => {
                      if (val) setPaymentMethod(val as PaymentMethod);
                    }}
                  >
                    <SelectTrigger id='detail-paymentMethod' className='w-full'>
                      <SelectValue>{PAYMENT_METHOD_LABELS[paymentMethod]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((pm) => {
                        const Icon = PAYMENT_METHOD_ICONS[pm];
                        return (
                          <SelectItem key={pm} value={pm} className='text-xs'>
                            <span className='flex items-center gap-1.5'>
                              <Icon className='size-3 text-muted-foreground' />
                              {PAYMENT_METHOD_LABELS[pm] ?? pm}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {/* Invoice Number */}
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='detail-invoiceNumber' className='text-xs font-medium'>
                    Invoice number
                  </Label>
                  <Affix icon={Hash}>
                    <Input
                      id='detail-invoiceNumber'
                      placeholder='e.g. INV-2026-001'
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      className='uppercase placeholder:normal-case'
                    />
                  </Affix>
                </div>
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='detail-completedAt' className='text-xs font-medium'>
                    Handover date &amp; time
                  </Label>
                  <Input
                    id='detail-completedAt'
                    type='datetime-local'
                    value={completedAt}
                    onChange={(e) => setCompletedAt(e.target.value)}
                    className='w-full'
                  />
                  <span className='text-xs text-muted-foreground'>
                    {completedAt ? `Handed over: ${formatReadableDateTime(completedAt)}` : 'Not collected yet.'}
                  </span>
                </div>
              </div>
            </section>

            <section className={CARD}>
              <div className='border-b border-border/60 pb-3'>
                <SectionTitle icon={MapPin} title='Customer & notes' hint='Address and private workshop notes.' />
              </div>

              {/* Customer Address Details in Form */}
              <div className='grid grid-cols-1 gap-3 @lg:grid-cols-2'>
                <div className='flex flex-col gap-1.5 @lg:col-span-2'>
                  <Label htmlFor='inbox-address' className='text-xs'>
                    Street address
                  </Label>
                  <Affix icon={MapPin}>
                    <Input
                      id='inbox-address'
                      placeholder='e.g. 14 Ballymount Road'
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className='w-full'
                    />
                  </Affix>
                </div>

                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='inbox-city' className='text-xs'>
                    City / county
                  </Label>
                  <Affix icon={Building2}>
                    <Input
                      id='inbox-city'
                      placeholder='Area or postcode'
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className='w-full'
                    />
                  </Affix>
                </div>

                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='inbox-eircode' className='text-xs'>
                    Eircode
                  </Label>
                  <Affix icon={Hash}>
                    <Input
                      id='inbox-eircode'
                      placeholder='D12 X345'
                      value={eircode}
                      onChange={(e) => setEircode(e.target.value.toUpperCase())}
                      className='uppercase placeholder:normal-case'
                    />
                  </Affix>
                </div>
              </div>

              <div className='grid gap-3'>
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='inbox-adminNotes' className='text-xs'>
                    Workshop notes (private)
                  </Label>
                  <Textarea
                    id='inbox-adminNotes'
                    rows={3}
                    placeholder='Add notes from customer call, parts quote, paint code, insurer reference...'
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    className='min-h-24 resize-y leading-relaxed'
                  />
                </div>
              </div>
            </section>

            <div
              className={cn(
                'flex items-center justify-between gap-3',
                !standalone && 'sticky bottom-0 z-10 -mx-4 -mb-4 border-t border-border/70 bg-background px-4 py-3',
              )}
            >
              {updateQuote.isError ? (
                <span className='flex items-center gap-1 text-xs text-destructive'>
                  <AlertCircle className='size-3.5' />
                  {updateQuote.error.message}
                </span>
              ) : (
                <span role='status' className='text-xs font-medium text-emerald-600 dark:text-emerald-400'>
                  {savedSuccess ? 'Saved' : ''}
                </span>
              )}

              <Button
                type='submit'
                size='sm'
                disabled={updateQuote.isPending}
                className='h-9 gap-1.5 bg-red-600 px-4 text-sm text-white hover:bg-red-700'
              >
                <Save className='size-3.5' />
                <span>{updateQuote.isPending ? 'Saving…' : 'Save Changes'}</span>
              </Button>
            </div>
          </form>
        </div>
      </div>

      {/* Lightbox Modal for Photo Preview */}
      {selectedPhoto && (
        <div
          className='fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4'
          onClick={() => setSelectedPhoto(null)}
        >
          <button
            type='button'
            onClick={() => setSelectedPhoto(null)}
            className='absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20'
          >
            <X className='size-5' />
          </button>
          <div
            className='relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-lg shadow-2xl'
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={selectedPhoto}
              alt='Full resolution damage photo'
              width={1400}
              height={900}
              className='max-h-[85vh] w-auto object-contain'
            />
          </div>
        </div>
      )}
    </div>
  );
}
