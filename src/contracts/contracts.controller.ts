import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createWriteStream, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import PDFDocument = require('pdfkit');
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../shared/guards/roles.guard';
import { RequestWithUser } from '../shared/interfaces/request-with-user.interface';
import { InsuranceRequestsService } from '../insurance-requests/insurance-requests.service';

@ApiTags('Contracts')
@ApiBearerAuth()
@Controller('contracts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ContractsController {
  constructor(private readonly insuranceRequestsService: InsuranceRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'List contracts (backed by insurance requests)' })
  async findAll(@Req() req: RequestWithUser) {
    const contracts = await this.insuranceRequestsService.findAll(req.user);
    return contracts.map((contract) => this.toContractResponse(contract as Record<string, any>));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get contract details' })
  async findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    const contract = await this.insuranceRequestsService.findOne(id, req.user);
    return this.toContractResponse(contract as Record<string, any>);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Generate/store contract PDF and return URL' })
  async getPdf(@Param('id') id: string, @Req() req: RequestWithUser) {
    const contract = await this.insuranceRequestsService.findOne(id, req.user);
    const fileName = `contract-${id}.pdf`;
    const contractsDir = join(process.cwd(), 'uploads', 'contracts');
    const filePath = join(contractsDir, fileName);

    mkdirSync(contractsDir, { recursive: true });

    if (!existsSync(filePath)) {
      await this.generateContractPdf(filePath, contract);
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const url = `${baseUrl}/uploads/contracts/${fileName}`;

    return {
      url
    };
  }

  private generateContractPdf(filePath: string, contract: Record<string, any>): Promise<void> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const stream = createWriteStream(filePath);

      stream.on('finish', () => resolve());
      stream.on('error', reject);
      doc.on('error', reject);

      doc.pipe(stream);

      doc.fontSize(22).text('Contrat d\'assurance transport', { align: 'left' });
      doc.moveDown();
      doc.fontSize(12).text(`Numero de contrat: ${contract.id}`);
      doc.text(`Statut: ${contract.status}`);
      doc.text(`Date de creation: ${new Date(contract.createdAt).toLocaleDateString('fr-FR')}`);
      doc.moveDown();
      doc.text('Informations transport', { underline: true });
      doc.text(`Origine: ${contract.origin}`);
      doc.text(`Destination: ${contract.destination}`);
      doc.text(`Type de transport: ${contract.transportType}`);
      doc.text(`Depart: ${new Date(contract.departureDate).toLocaleDateString('fr-FR')}`);
      doc.text(`Arrivee: ${new Date(contract.arrivalDate).toLocaleDateString('fr-FR')}`);
      doc.moveDown();
      doc.text('Marchandise', { underline: true });
      doc.text(`Type: ${contract.cargoType}`);
      doc.text(`Valeur declaree: ${contract.cargoValue} TND`);
      doc.moveDown();
      doc.text('Document genere automatiquement par STAR Assurance.');

      doc.end();
    });
  }

  private toContractResponse(contract: Record<string, any>) {
    const id = (contract.id ?? contract._id)?.toString();
    return {
      id,
      _id: id,
      userId: contract.userId?.toString?.() ?? contract.userId ?? '',
      cargoType: contract.cargoType,
      cargoValue: contract.cargoValue,
      origin: contract.origin,
      destination: contract.destination,
      transportType: contract.transportType,
      departureDate:
        contract.departureDate instanceof Date
          ? contract.departureDate.toISOString()
          : contract.departureDate,
      arrivalDate:
        contract.arrivalDate instanceof Date
          ? contract.arrivalDate.toISOString()
          : contract.arrivalDate,
      hazardousMaterials: contract.hazardousMaterials,
      temperatureControlled: contract.temperatureControlled,
      status: contract.status,
      createdAt:
        contract.createdAt instanceof Date ? contract.createdAt.toISOString() : contract.createdAt,
      updatedAt:
        contract.updatedAt instanceof Date ? contract.updatedAt.toISOString() : contract.updatedAt
    };
  }
}
