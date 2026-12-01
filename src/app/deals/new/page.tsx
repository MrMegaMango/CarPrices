'use client'

import { Suspense, useState, useEffect, useCallback, useRef, type ComponentProps } from 'react'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { format } from 'date-fns'
import { useSession } from 'next-auth/react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Navigation } from '@/components/navigation'
import { useContinueShopping } from '@/components/continue-shopping'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { CarMake, CarModel } from '@/types'

type NumberInputProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value?: number
  onChange: (value: number | undefined) => void
  currency?: boolean
}

// Keep the text being edited (including separators and a trailing decimal) in the field.
function NumberInput({ value, onChange, currency, inputMode = 'decimal', ...props }: NumberInputProps) {
  const [text, setText] = useState(value === undefined ? '' : String(value))

  return (
    <Input
      {...props}
      type="text"
      inputMode={inputMode}
      value={text}
      onChange={(event) => {
        const raw = event.target.value
        setText(raw)
        if (!raw.trim()) {
          onChange(undefined)
          return
        }
        const amount = currency ? raw.trim().replace(/^(-?)\$\s*/, '$1') : raw.trim()
        const valid = /^-?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(amount)
        const number = Number(amount.replaceAll(',', ''))
        onChange(valid && (inputMode !== 'numeric' || Number.isInteger(number)) ? number : NaN)
      }}
    />
  )
}

const dollarAmount = z.number({ error: 'Enter a dollar amount, such as 32,500.50' })
const dealFormSchema = z.object({
  makeId: z.string().min(1, 'Please select a make'),
  modelId: z.string().min(1, 'Please select a model'),
  year: z.number().min(1990).max(new Date().getFullYear() + 2),
  trim: z.string().optional(),
  exteriorColor: z.string().optional(),
  interiorColor: z.string().optional(),
  msrp: dollarAmount.positive('MSRP must be positive'),
  sellingPrice: dollarAmount.positive('Selling price must be positive'),
  otdPrice: dollarAmount.positive('Out-the-door price must be positive').optional(),
  rebates: dollarAmount.optional(),

  dealerName: z.string().optional(),
  dealerLocation: z.string().optional(),
  dealDate: z.string().min(1, 'Please select a deal date'),
  financingRate: z.number().optional(),
  financingTerm: z.number().optional(),
  downPayment: dollarAmount.optional(),
  monthlyPayment: dollarAmount.optional(),
  notes: z.string().optional(),
  isLeased: z.boolean(),
  leaseTermMonths: z.number().optional(),
  mileageAllowance: z.number().optional(),
})

type DealFormData = z.infer<typeof dealFormSchema>

// Reports use random hex IDs, legacy CUIDs, or forum import keys.
const reportIdPattern = /^(?:[a-f0-9]{32}|c[a-z0-9]{24}|forum_[A-Za-z0-9_-]+)$/

function NewDealForm() {
  const router = useRouter()
  const requestedReport = useSearchParams().get('report')
  const reportId = requestedReport && reportIdPattern.test(requestedReport) ? requestedReport : null
  const formPath = reportId ? '/deals/new?report=' + encodeURIComponent(reportId) : '/deals/new'
  const destination = reportId ? '/deals/' + encodeURIComponent(reportId) : '/deals'
  const { status } = useSession()
  const [makes, setMakes] = useState<CarMake[]>([])
  const [models, setModels] = useState<CarModel[]>([])
  const [filteredModels, setFilteredModels] = useState<CarModel[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isClient, setIsClient] = useState(false)
  const [isLoadingData, setIsLoadingData] = useState(true)
  const [showCustomMake, setShowCustomMake] = useState(false)
  const [showCustomModel, setShowCustomModel] = useState(false)
  const [customMakeName, setCustomMakeName] = useState('')
  const [customModelName, setCustomModelName] = useState('')
  const [isCreatingMake, setIsCreatingMake] = useState(false)
  const [isCreatingModel, setIsCreatingModel] = useState(false)

  const optionalDetails = useRef<HTMLDetailsElement>(null)
  const action = useRef<'publish' | 'browse' | 'navigate' | null>(null)
  const [navigating, setNavigating] = useState(false)
  const [browseAt, setBrowseAt] = useState<'intro' | 'submit'>('intro')

  const openReports = () => {
    action.current = 'navigate'
    setNavigating(true)
    router.push(destination)
  }
  const { continueShopping, pending, failed } = useContinueShopping(openReports)

  const browseWithoutPrice = async (from: 'intro' | 'submit') => {
    if (action.current) return
    action.current = 'browse'
    setBrowseAt(from)
    try {
      await continueShopping()
    } finally {
      if (action.current === 'browse') action.current = null
    }
  }

  const form = useForm<DealFormData>({
    resolver: zodResolver(dealFormSchema),
    defaultValues: {
      isLeased: false,
      dealDate: format(new Date(), 'yyyy-MM-dd'),
    },
  })

  const selectedMakeId = form.watch('makeId')
  const isLeased = form.watch('isLeased')

  const fetchMakes = async () => {
    try {
      const response = await fetch('/api/makes')
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const data = await response.json()
      console.log('Fetched makes data:', data) // Debug log
      // Ensure data is an array before setting state
      setMakes(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Error fetching makes:', error)
      setMakes([]) // Ensure makes is always an array
      toast.error('Failed to load car makes')
    }
  }

  const fetchModels = async () => {
    try {
      const response = await fetch('/api/models')
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const data = await response.json()
      // Ensure data is an array before setting state
      setModels(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Error fetching models:', error)
      setModels([]) // Ensure models is always an array
      toast.error('Failed to load car models')
    }
  }

  const fetchData = useCallback(async () => {
    setIsLoadingData(true)
    await Promise.all([fetchMakes(), fetchModels()])
    setIsLoadingData(false)
  }, [])

  const createCustomMake = async () => {
    if (!customMakeName.trim()) {
      toast.error('Please enter a make name')
      return
    }

    setIsCreatingMake(true)
    try {
      const response = await fetch('/api/makes/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: customMakeName.trim() }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create make')
      }

      const newMake = await response.json()
      setMakes(prev => [...prev, newMake])
      form.setValue('makeId', newMake.id)
      setCustomMakeName('')
      setShowCustomMake(false)
      toast.success(`Added "${newMake.name}" to car makes`)
    } catch (error) {
      console.error('Error creating make:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to create make')
    } finally {
      setIsCreatingMake(false)
    }
  }

  const createCustomModel = async () => {
    if (!customModelName.trim()) {
      toast.error('Please enter a model name')
      return
    }

    if (!selectedMakeId) {
      toast.error('Please select a make first')
      return
    }

    setIsCreatingModel(true)
    try {
      const response = await fetch('/api/models/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          name: customModelName.trim(),
          makeId: selectedMakeId 
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create model')
      }

      const newModel = await response.json()
      setModels(prev => [...prev, newModel])
      
      // Update filtered models if the new model belongs to the selected make
      if (newModel.makeId === selectedMakeId) {
        setFilteredModels(prev => [...prev, newModel])
      }
      
      form.setValue('modelId', newModel.id)
      setCustomModelName('')
      setShowCustomModel(false)
      toast.success(`Added "${newModel.name}" to car models`)
    } catch (error) {
      console.error('Error creating model:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to create model')
    } finally {
      setIsCreatingModel(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (selectedMakeId) {
      const filtered = models.filter(model => model.makeId === selectedMakeId)
      setFilteredModels(filtered)
      // Reset model selection when make changes
      if (form.getValues('modelId') && !filtered.find(m => m.id === form.getValues('modelId'))) {
        form.setValue('modelId', '')
      }
    } else {
      setFilteredModels([])
    }
  }, [selectedMakeId, models, form])

  // Handle hydration
  useEffect(() => {
    setIsClient(true)
  }, [])

  const onSubmit = async (data: DealFormData) => {
    if (action.current) return
    action.current = 'publish'
    setIsSubmitting(true)
    
    try {
      const response = await fetch('/api/deals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create price report')
      }

      await response.json()
      toast.success('Your price report is published')
      openReports()
    } catch (error) {
      console.error('Error creating price report:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to create price report')
    } finally {
      if (action.current === 'publish') action.current = null
      setIsSubmitting(false)
    }
  }

  const formLoading = status === 'loading' || !isClient || isLoadingData
  const busy = isSubmitting || pending || navigating
  const browseFeedback = pending ? (
    <p role="status" className="text-sm text-gray-600">Opening reports…</p>
  ) : failed ? (
    <p role="alert" className="text-sm text-red-700">
      Couldn’t open the reports.{' '}
      <button type="button" className="font-medium underline" disabled={busy} onClick={() => void browseWithoutPrice(browseAt)}>
        Try again
      </button>
    </p>
  ) : null

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 25 }, (_, i) => currentYear - i + 2)

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <div data-engagement-module="intro" className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Share your price report</h1>
          <Button
            type="button"
            variant="outline"
            className="mt-3 min-h-11"
            onClick={() => void browseWithoutPrice('intro')}
            disabled={busy}
          >
            I don’t know my price. Keep browsing
          </Button>
          {browseAt === 'intro' && browseFeedback}
          {status === 'unauthenticated' && (
            <p className="mt-2 text-sm text-gray-600">
              You can publish as a guest.{' '}
              <Link href={'/signin?callbackUrl=' + encodeURIComponent(formPath)} className="underline underline-offset-2">
                Sign in
              </Link>{' '}
              to manage your report later.
            </p>
          )}
        </div>

        {formLoading ? (
          <p role="status" className="flex items-center gap-2 py-6 text-sm text-gray-600">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            Loading the price report form…
          </p>
        ) : <Form {...form}>
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit(onSubmit, (errors) => {
              const details = optionalDetails.current
              if (details && Object.keys(errors).some(name => details.querySelector(`[name="${name}"]`))) {
                details.open = true
              }
            })}
          >
            <div data-engagement-module="required" className="grid gap-4 rounded-lg border bg-white p-4 sm:grid-cols-2 sm:p-6">
              <FormField
                control={form.control}
                name="makeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Make</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        if (value === '__add_custom__') {
                          setShowCustomMake(true)
                          return
                        }
                        field.onChange(value)
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger ref={field.ref} onBlur={field.onBlur}>
                          <SelectValue placeholder="Select make" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Array.isArray(makes) && makes.length > 0 && makes.map((make) => (
                          <SelectItem key={make.id} value={make.id}>
                            {make.name}
                          </SelectItem>
                        ))}
                        <SelectItem
                          value="__add_custom__"
                          onClick={(e) => {
                            e.preventDefault()
                            setShowCustomMake(true)
                          }}
                          className="text-blue-600 font-medium"
                        >
                          + Add Custom Make
                        </SelectItem>
                        {makes.length === 0 && (
                          <SelectItem value="__loading__" disabled>
                            Loading makes...
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />

                    {/* Custom Make Input */}
                    {showCustomMake && (
                      <div className="mt-2 p-3 border rounded-md bg-blue-50">
                        <div className="flex items-center gap-2">
                          <Input
                            placeholder="Enter custom make name"
                            value={customMakeName}
                            onChange={(e) => setCustomMakeName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                createCustomMake()
                              }
                            }}
                          />
                          <Button
                            type="button"
                            onClick={createCustomMake}
                            disabled={isCreatingMake || !customMakeName.trim()}
                            size="sm"
                          >
                            {isCreatingMake ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              'Add'
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setShowCustomMake(false)
                              setCustomMakeName('')
                            }}
                            size="sm"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="modelId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        if (value === '__add_custom_model__') {
                          setShowCustomModel(true)
                          return
                        }
                        field.onChange(value)
                      }}
                      value={field.value}
                      disabled={!selectedMakeId}
                    >
                      <FormControl>
                        <SelectTrigger ref={field.ref} onBlur={field.onBlur}>
                          <SelectValue placeholder="Select model" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Array.isArray(filteredModels) && filteredModels.length > 0 && filteredModels.map((model) => (
                          <SelectItem key={model.id} value={model.id}>
                            {model.name}
                          </SelectItem>
                        ))}
                        {selectedMakeId && (
                          <SelectItem
                            value="__add_custom_model__"
                            onClick={(e) => {
                              e.preventDefault()
                              setShowCustomModel(true)
                            }}
                            className="text-blue-600 font-medium"
                          >
                            + Add Custom Model
                          </SelectItem>
                        )}
                        {!selectedMakeId && (
                          <SelectItem value="__select_make_first__" disabled>
                            Select a make first
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />

                    {/* Custom Model Input */}
                    {showCustomModel && (
                      <div className="mt-2 p-3 border rounded-md bg-blue-50">
                        <div className="flex items-center gap-2">
                          <Input
                            placeholder="Enter custom model name"
                            value={customModelName}
                            onChange={(e) => setCustomModelName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                createCustomModel()
                              }
                            }}
                          />
                          <Button
                            type="button"
                            onClick={createCustomModel}
                            disabled={isCreatingModel || !customModelName.trim()}
                            size="sm"
                          >
                            {isCreatingModel ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              'Add'
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setShowCustomModel(false)
                              setCustomModelName('')
                            }}
                            size="sm"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="year"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model year</FormLabel>
                    <Select value={field.value?.toString()} onValueChange={(value) => field.onChange(Number(value))}>
                      <FormControl>
                        <SelectTrigger ref={field.ref} onBlur={field.onBlur}>
                          <SelectValue placeholder="Select year" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {years.map((year) => (
                          <SelectItem key={year} value={year.toString()}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="dealDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deal date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="msrp"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sticker price (MSRP)</FormLabel>
                    <FormControl>
                      <NumberInput
                        {...field}
                        currency
                        placeholder="e.g., 35,000"
                        className="placeholder:opacity-50"
                      />
                    </FormControl>
                    <FormDescription>Price on the window sticker, in dollars.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="sellingPrice"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sale price</FormLabel>
                    <FormControl>
                      <NumberInput
                        {...field}
                        currency
                        placeholder="e.g., 32,000"
                        className="placeholder:opacity-50"
                      />
                    </FormControl>
                    <FormDescription>What you paid before taxes and fees, in dollars.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <details ref={optionalDetails} className="rounded-lg border bg-white">
              <summary data-engagement-module="optional-toggle" className="cursor-pointer rounded-lg px-4 py-3 font-medium text-gray-900 focus-visible:outline-2 sm:px-6">
                Add optional details
              </summary>
              <div data-engagement-module="optional" className="grid gap-4 border-t p-4 sm:grid-cols-2 sm:p-6">
                <FormField
                  control={form.control}
                  name="trim"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Trim</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., LX, EX, Sport" className="placeholder:opacity-50" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="exteriorColor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Exterior Color</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Deep Blue" className="placeholder:opacity-50" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="interiorColor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Interior Color</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Black" className="placeholder:opacity-50" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="otdPrice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Out-the-Door Price ($)</FormLabel>
                      <FormControl>
                        <NumberInput
                          {...field}
                          currency
                          placeholder="e.g., 34,500"
                          className="placeholder:opacity-50"
                        />
                      </FormControl>
                      <FormDescription>Total price including taxes, fees, etc.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="rebates"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rebates/Incentives ($)</FormLabel>
                      <FormControl>
                        <NumberInput
                          {...field}
                          currency
                          placeholder="e.g., 2,000"
                          className="placeholder:opacity-50"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="dealerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Dealer Name</FormLabel>
                      <FormControl>
                        <Input placeholder="ABC Honda" className="placeholder:opacity-50" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="dealerLocation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Dealer Location</FormLabel>
                      <FormControl>
                        <Input placeholder="San Francisco, CA" className="placeholder:opacity-50" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="isLeased"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>This is a lease deal</FormLabel>
                      </div>
                    </FormItem>
                  )}
                />

                {!isLeased && (
                  <>
                    <FormField
                      control={form.control}
                      name="financingRate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Financing Rate (%)</FormLabel>
                          <FormControl>
                            <NumberInput
                              {...field}
                              placeholder="e.g., 5.5"
                              className="placeholder:opacity-50"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="financingTerm"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Financing Term (months)</FormLabel>
                          <FormControl>
                            <NumberInput
                              {...field}
                              inputMode="numeric"
                              placeholder="e.g., 60"
                              className="placeholder:opacity-50"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="downPayment"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Down Payment ($)</FormLabel>
                          <FormControl>
                            <NumberInput
                              {...field}
                              currency
                              placeholder="e.g., 5,000"
                              className="placeholder:opacity-50"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}

                {isLeased && (
                  <>
                    <FormField
                      control={form.control}
                      name="leaseTermMonths"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Lease Term (months)</FormLabel>
                          <FormControl>
                            <NumberInput
                              {...field}
                              inputMode="numeric"
                              placeholder="e.g., 36"
                              className="placeholder:opacity-50"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="mileageAllowance"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Annual Mileage Allowance</FormLabel>
                          <FormControl>
                            <NumberInput
                              {...field}
                              inputMode="numeric"
                              placeholder="e.g., 12,000"
                              className="placeholder:opacity-50"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}

                <FormField
                  control={form.control}
                  name="monthlyPayment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Monthly Payment ($)</FormLabel>
                      <FormControl>
                        <NumberInput
                          {...field}
                          currency
                          placeholder="e.g., 450"
                          className="placeholder:opacity-50"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Anything else buyers should know?"
                          className="min-h-[100px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </details>

            <div data-engagement-module="submit" className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => void browseWithoutPrice('submit')} disabled={busy}>
                Keep browsing
              </Button>
              <Button type="submit" disabled={busy}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSubmitting ? 'Publishing...' : 'Publish price report'}
              </Button>
              {browseAt === 'submit' && browseFeedback && (
                <div className="w-full text-right">{browseFeedback}</div>
              )}
            </div>
          </form>
        </Form>}
      </main>
    </div>
  )
}

export default function NewDealPage() {
  return (
    <Suspense fallback={<p role="status" className="p-6">Loading price report form…</p>}>
      <NewDealForm />
    </Suspense>
  )
}
